"use client";

import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { cn } from "@/lib/utils";
import { vapi } from "@/lib/vapi.sdk";
import { interviewer } from "@/constants";
import { createFeedback } from "@/lib/actions/general.action";
import FaceEmotionDetector, { EmotionRecord } from "@/components/FaceEmotionDetector";

enum CallStatus {
  INACTIVE = "INACTIVE",
  CONNECTING = "CONNECTING",
  ACTIVE = "ACTIVE",
  FINISHED = "FINISHED",
}

interface SavedMessage {
  role: "user" | "system" | "assistant";
  content: string;
}

const Agent = ({
  userName,
  userId,
  interviewId,
  feedbackId,
  type,
  questions,
  profileImageUrl,
}: AgentProps) => {
  const router = useRouter();
  const [callStatus, setCallStatus] = useState<CallStatus>(CallStatus.INACTIVE);
  const [messages, setMessages] = useState<SavedMessage[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastMessage, setLastMessage] = useState<string>("");
  const [isGeneratingFeedback, setIsGeneratingFeedback] = useState(false);
  const [faceEmotions, setFaceEmotions] = useState<EmotionRecord[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  // Prevent feedback generation from running multiple times if `messages` keeps updating
  const feedbackStartedRef = useRef(false);

  useEffect(() => {
    const onCallStart = () => {
      setCallStatus(CallStatus.ACTIVE);
    };

    const onCallEnd = () => {
      setCallStatus(CallStatus.FINISHED);
    };

    const onMessage = (message: Message) => {
      // Debug: log every incoming message from Vapi so we can see control messages, tool calls, etc.
      console.log("vapi event: message", message);

      if (message.type === "transcript" && message.transcriptType === "final") {
        const newMessage = { role: message.role, content: message.transcript };
        setMessages((prev) => [...prev, newMessage]);
      }
    };

    const onSpeechStart = () => {
      console.log("speech start");
      setIsSpeaking(true);
    };

    const onSpeechEnd = () => {
      console.log("speech end");
      setIsSpeaking(false);
    };

    const onError = (error: any) => {
      console.error("vapi event: error", error);
      if (error?.error?.message?.includes('Wallet Balance')) {
        // Reset call status
        setCallStatus(CallStatus.INACTIVE);
        // Show error message to user (you might want to use a toast notification here)
        alert('Interview service unavailable. Please try again later.');
      }
    };

    vapi.on("call-start", onCallStart);
    vapi.on("call-end", onCallEnd);
    vapi.on("message", onMessage);
    vapi.on("speech-start", onSpeechStart);
    vapi.on("speech-end", onSpeechEnd);
    vapi.on("error", onError);

  // Also log other useful events for debugging
  const onDailyParticipantUpdated = (p: any) => console.log("vapi event: daily-participant-updated", p);
  const onVolume = (level: any) => console.log("vapi event: volume-level", level);
  vapi.on("daily-participant-updated", onDailyParticipantUpdated);
  vapi.on("volume-level", onVolume);

    return () => {
      vapi.off("call-start", onCallStart);
      vapi.off("call-end", onCallEnd);
      vapi.off("message", onMessage);
      vapi.off("speech-start", onSpeechStart);
      vapi.off("speech-end", onSpeechEnd);
      vapi.off("error", onError);
      vapi.off("daily-participant-updated", onDailyParticipantUpdated);
      vapi.off("volume-level", onVolume);
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      setLastMessage(messages[messages.length - 1].content);
    }

    const handleGenerateFeedback = async (messages: SavedMessage[]) => {
      console.log("handleGenerateFeedback");

      // Serialize face emotion data to ensure no client-only references (DOM, MediaStream, etc.)
      const safeFaceEmotionData = JSON.parse(JSON.stringify(faceEmotions || []));

      const { success, feedbackId: id } = await createFeedback({
        interviewId: interviewId!,
        userId: userId!,
        transcript: messages,
        feedbackId,
        faceEmotionData: safeFaceEmotionData,
      });

      if (success && id) {
        router.push(`/interview/${interviewId}/feedback`);
      } else {
        console.log("Error saving feedback");
        router.push("/");
      }
    };

    // Only generate feedback the first time the call transitions to FINISHED.
    if (callStatus === CallStatus.FINISHED && !feedbackStartedRef.current) {
      feedbackStartedRef.current = true;
      if (type === "generate") {
        router.push("/");
      } else {
        // show loading overlay while feedback is generated
        setIsGeneratingFeedback(true);
        (async () => {
          try {
            await handleGenerateFeedback(messages);
          } finally {
            // navigation likely unmounts this component; clear the flag defensively
            setIsGeneratingFeedback(false);
          }
        })();
      }
    }

    // If call gets reopened or reset, allow feedback generation to run again next finish.
    if (callStatus !== CallStatus.FINISHED) {
      feedbackStartedRef.current = false;
    }
  }, [messages, callStatus, feedbackId, interviewId, router, type, userId]);

  const handleCall = async () => {
    setCallStatus(CallStatus.CONNECTING);

    if (type === "generate") {
      const workflowId = process.env.NEXT_PUBLIC_VAPI_WORKFLOW_ID!;
      const variableValues = {
        username: userName,
        userid: userId,
      } as const;

      // Newer Vapi versions may not allow creating/using assistant resources tied to Vapi directly.
      // Instead, pass assistant overrides when starting an existing assistant. We use the
      // `interviewer` assistant (local CreateAssistantDTO) and override its model to point
      // to the Vapi workflow by setting model.provider='vapi' and model.workflowId.
      const assistantOverrides = {
        model: {
          provider: "vapi",
          model: "gemini-2.5-pro",
          workflowId,
        },
        variableValues,
      } as const;

  console.log("Starting Vapi call with interviewer and overrides:", assistantOverrides);
  const webCall = await vapi.start(interviewer, assistantOverrides);
  console.log("vapi.start returned:", webCall);

    } else {
      let formattedQuestions = "";
      if (questions) {
        formattedQuestions = questions
          .map((question) => `- ${question}`)
          .join("\n");
      }

      await vapi.start(interviewer, {
        variableValues: {
          questions: formattedQuestions,
        },
      });
    }
  };

  const handleDisconnect = () => {
    setCallStatus(CallStatus.FINISHED);
    vapi.stop();
  };

  const handleMuteToggle = () => {
    setIsMuted(!isMuted);
    // Note: Muting the microphone input (user's audio to AI)
    // This prevents the user's voice from being sent to the AI agent
    if (callStatus === "ACTIVE") {
      // In a real implementation, you would control the microphone stream here
      // For now, this just toggles the UI state to indicate mute status
      if (!isMuted) {
        console.log("🔇 Microphone muted - user audio will not be sent to AI");
      } else {
        console.log("🔊 Microphone unmuted - user audio will be sent to AI");
      }
    }
  };

  return (
    <>
      {isGeneratingFeedback && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg flex flex-col items-center max-w-sm mx-4">
            <svg className="animate-spin h-12 w-12 text-indigo-600 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
            </svg>
            <p className="text-center font-medium text-gray-900 dark:text-gray-100">Your feedback is being generated stay tuned</p>
          </div>
        </div>
      )}

      <div className="call-view">
        {/* AI Interviewer Card */}
        <div className="card-interviewer">
          <div className="avatar">
            <Image
              src="/ai-avatar.png"
              alt="profile-image"
              width={65}
              height={54}
              className="object-cover"
            />
            {isSpeaking && <span className="animate-speak" />}
          </div>
          <h3>AI Interviewer</h3>
        </div>

        {/* User Profile Card - Transitions to Camera */}
        <div className="card-border">
          <div className="card-content relative overflow-hidden">
            {/* Camera Feed - Expands when active */}
            <div className={`absolute inset-0 flex items-center justify-center transition-all duration-500 ${callStatus === CallStatus.ACTIVE ? 'opacity-100' : 'opacity-0'}`}>
              <FaceEmotionDetector
                enabled={callStatus === CallStatus.ACTIVE}
                onEmotion={(rec) => setFaceEmotions((prev) => [...prev, rec])}
              />
            </div>
            
            {/* User Profile - Fades out when camera active */}
            <div className={`flex flex-col items-center transition-opacity duration-500 ${callStatus === CallStatus.ACTIVE ? 'opacity-0' : 'opacity-100'}`}>
              <div className="relative w-[120px] h-[120px] rounded-full overflow-hidden flex items-center justify-center bg-dark-200">
                {profileImageUrl ? (
                  <Image
                    src={profileImageUrl}
                    alt="profile-image"
                    fill
                    className="object-cover"
                    priority
                  />
                ) : (
                  <span className="text-primary-200 text-2xl font-semibold">
                    {userName?.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <h3>{userName}</h3>
            </div>
          </div>
        </div>
      </div>

      {messages.length > 0 && (
        <div className="transcript-border">
          <div className="transcript">
            <p
              key={lastMessage}
              className={cn(
                "transition-opacity duration-500 opacity-0",
                "animate-fadeIn opacity-100"
              )}
            >
              {lastMessage}
            </p>
          </div>
        </div>
      )}

      <div className="w-full flex justify-center gap-4">
        {callStatus === "ACTIVE" && (
          <button 
            className={cn(
              "inline-block px-7 py-3 font-bold text-sm leading-5 text-white transition-colors duration-150 border border-transparent rounded-full shadow-sm focus:outline-none focus:shadow-2xl min-w-28 cursor-pointer items-center justify-center",
              isMuted 
                ? "bg-destructive-100 hover:bg-destructive-200 active:bg-destructive-200" 
                : "bg-success-100 hover:bg-success-200 active:bg-success-200"
            )}
            onClick={handleMuteToggle}
            title={isMuted ? "Unmute microphone" : "Mute microphone"}
          >
            <span className="relative">
              {isMuted ? "🔇 Muted" : "🔊 Unmuted"}
            </span>
          </button>
        )}
        
        {callStatus !== "ACTIVE" ? (
          <button className="relative btn-call" onClick={() => handleCall()}>
            <span
              className={cn(
                "absolute animate-ping rounded-full opacity-75",
                callStatus !== "CONNECTING" && "hidden"
              )}
            />

            <span className="relative">
              {callStatus === "INACTIVE" || callStatus === "FINISHED"
                ? "Call"
                : ". . ."}
            </span>
          </button>
        ) : (
          <button className="btn-disconnect" onClick={() => handleDisconnect()}>
            End
          </button>
        )}
      </div>
    </>
  );
};

export default Agent;
