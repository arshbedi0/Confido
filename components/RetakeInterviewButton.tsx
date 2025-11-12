"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useState } from "react";

interface RetakeInterviewButtonProps {
  interviewId: string;
}

const RetakeInterviewButton = ({ interviewId }: RetakeInterviewButtonProps) => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const handleRetake = () => {
    setIsLoading(true);
    // Small delay for smooth transition visibility
    setTimeout(() => {
      router.push(`/interview/${interviewId}`);
    }, 500);
  };

  return (
    <>
      {isLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm transition-all duration-300">
          <div className="bg-dark-200 p-8 rounded-2xl flex flex-col items-center gap-4 border border-primary-200/20 animate-fadeIn">
            <svg className="animate-spin h-12 w-12 text-primary-200" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
            </svg>
            <p className="text-center font-medium text-light-100">
              Preparing your interview...
            </p>
          </div>
        </div>
      )}

      <Button className="btn-primary flex-1" onClick={handleRetake}>
        <p className="text-sm font-semibold text-black text-center">
          Retake Interview
        </p>
      </Button>
    </>
  );
};

export default RetakeInterviewButton;
