"use client";

import React, { useEffect, useRef } from "react";
import * as faceapi from "face-api.js";

type EmotionRecord = {
  timestamp: string;
  expressions: { [key: string]: number };
  dominant: string;
  confidence: number;
};

interface Props {
  enabled: boolean;
  onEmotion?: (data: EmotionRecord) => void;
}

// NOTE: This component requires downloading face-api models into /public/models
// See README instructions after adding the component.
const FaceEmotionDetector: React.FC<Props> = ({ enabled, onEmotion }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadModels = async () => {
      const MODEL_URL = "/models"; // put models under public/models
      try {
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error("Failed to load face-api models:", e);
      }
    };

    const startVideo = async () => {
      if (!videoRef.current) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { 
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 60 } // Reduce frame rate to minimize flickering
          }, 
          audio: false 
        });
        if (!mounted) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("Unable to access camera for face emotion detection:", err);
      }
    };

    const detectLoop = async () => {
      if (!videoRef.current) return;
      try {
        const detection = await faceapi
          .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions())
          .withFaceExpressions();

        if (detection && detection.expressions) {
          const expressions = detection.expressions as { [k: string]: number };
          let dominant = "neutral";
          let confidence = 0;
          Object.entries(expressions).forEach(([k, v]) => {
            if (v > confidence) {
              dominant = k;
              confidence = v;
            }
          });

          const record: EmotionRecord = {
            timestamp: new Date().toISOString(),
            expressions,
            dominant,
            confidence,
          };

          if (onEmotion) onEmotion(record);
        }
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error("Face emotion detection error:", e);
      } finally {
        rafRef.current = window.setTimeout(() => {
          if (enabled) detectLoop();
        }, 1000); // sample every 1000ms (1 second) to reduce frame processing
      }
    };

    if (enabled) {
      loadModels().then(() => startVideo().then(() => detectLoop()));
    }

    return () => {
      mounted = false;
      if (rafRef.current) clearTimeout(rafRef.current);
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
        tracks.forEach((t) => t.stop());
      }
    };
  }, [enabled, onEmotion]);

  return (
    <video 
      ref={videoRef} 
      muted 
      playsInline 
      className="w-full h-full object-cover rounded-lg"
    />
  );
};

export type { EmotionRecord };
export default FaceEmotionDetector;
