"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { Button } from "@/components/ui/button";

const SummaryPage = () => {
  const router = useRouter();
  const params = useParams();
  const [interviewId, setInterviewId] = useState<string>("");
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchSummary = async () => {
      try {
        setLoading(true);
        const id = params.id as string;
        setInterviewId(id);

        // Call the API route which will handle user authentication and summary generation
        const response = await fetch(`/api/summary/${id}`, {
          method: "GET",
          credentials: "include",
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || "Failed to fetch summary");
        }

        const data = await response.json();
        setSummary(data.summary);
      } catch (err) {
        console.error("Error fetching summary:", err);
        setError(err instanceof Error ? err.message : "An error occurred");
      } finally {
        setLoading(false);
      }
    };

    if (params.id) {
      fetchSummary();
    }
  }, [params]);

  if (loading) {
    return (
      <section className="section-feedback">
        <div className="flex flex-col items-center justify-center min-h-screen">
          <svg
            className="animate-spin h-12 w-12 text-primary-200 mb-4"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            ></path>
          </svg>
          <p className="text-lg font-semibold">Generating your summary report...</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="section-feedback">
        <div className="flex flex-col items-center justify-center min-h-screen">
          <p className="text-destructive-100 text-lg mb-4">Error: {error}</p>
          <Button className="btn-primary">
            <Link href="/">Back to Dashboard</Link>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="section-feedback">
      <div className="flex flex-row justify-center mb-8">
        <h1 className="text-4xl font-semibold">Interview Summary Report</h1>
      </div>

      {summary && (
        <div className="flex flex-col gap-6">
          {/* Placement Readiness - Hero Section */}
          <div className="bg-gradient-to-b from-primary-200/20 to-primary-200/5 border border-primary-200/30 p-8 rounded-2xl text-center">
            <p className="text-light-100 mb-2">Placement Readiness Score</p>
            <h2 className="text-6xl font-bold text-primary-200 mb-2">{summary.placementReadinessPercentage}%</h2>
            <p className="text-xl text-light-100">{summary.placementReadinessLabel}</p>
          </div>

          {/* Executive Summary */}
          <div className="bg-dark-200 p-6 rounded-2xl border border-primary-200/20">
            <h3 className="mb-4 text-primary-200">Executive Summary</h3>
            <p className="text-light-100 leading-relaxed">{summary.executiveSummary}</p>
          </div>

          {/* Key Reasons */}
          <div className="bg-dark-200 p-6 rounded-2xl border border-primary-200/20">
            <h3 className="mb-4 text-primary-200">Key Reasons</h3>
            <ul className="space-y-3">
              {summary.keyReasons && summary.keyReasons.map((reason: string, index: number) => (
                <li key={index} className="flex items-start gap-3 text-light-100">
                  <span className="inline-block w-6 h-6 bg-primary-200 rounded-full text-center text-dark-100 font-bold text-sm flex-shrink-0 flex items-center justify-center">
                    {index + 1}
                  </span>
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Recommendations */}
          <div className="bg-dark-200 p-6 rounded-2xl border border-primary-200/20">
            <h3 className="mb-4 text-primary-200">Recommendations for Growth</h3>
            <ul className="space-y-3">
              {summary.recommendations && summary.recommendations.map((rec: string, index: number) => (
                <li key={index} className="flex items-start gap-3 text-light-100">
                  <span className="inline-block w-2 h-2 bg-primary-200 rounded-full mt-2 flex-shrink-0"></span>
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Readiness Indicator */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-dark-200 p-6 rounded-2xl text-center border border-primary-200/20">
              <p className="text-sm text-light-100 mb-3">Overall Readiness</p>
              <div className="w-full bg-dark-100 rounded-full h-3 overflow-hidden mb-4">
                <div
                  className="bg-primary-200 h-full transition-all duration-1000"
                  style={{ width: `${summary.placementReadinessPercentage}%` }}
                />
              </div>
              <p className="text-4xl font-bold text-primary-200">{summary.placementReadinessPercentage}%</p>
            </div>

            {summary.placementReadinessPercentage >= 80 && (
              <div className="bg-success-100 bg-opacity-10 p-6 rounded-2xl border border-success-100 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-2xl text-success-100 font-bold mb-2">✓</p>
                  <p className="text-success-100 font-semibold text-lg">Ready for Placement</p>
                  <p className="text-sm text-light-100 mt-2">Strong candidate profile</p>
                </div>
              </div>
            )}

            {summary.placementReadinessPercentage >= 60 && summary.placementReadinessPercentage < 80 && (
              <div className="bg-yellow-500 bg-opacity-10 p-6 rounded-2xl border border-yellow-500 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-2xl text-yellow-500 font-bold mb-2">→</p>
                  <p className="text-yellow-500 font-semibold text-lg">Potential Candidate</p>
                  <p className="text-sm text-light-100 mt-2">Needs development</p>
                </div>
              </div>
            )}

            {summary.placementReadinessPercentage < 60 && (
              <div className="bg-destructive-100 bg-opacity-10 p-6 rounded-2xl border border-destructive-100 flex items-center justify-center text-black">
                <div className="text-center">
                  <p className="text-3xl font-bold mb-2 text-gray-800">!</p>
                  <p className="text-[2rem] font-bold text-lg text-gray-800">Needs Support</p>
                  <p className="text-[1rem] text-sm text-light-100 mt-2">Focus on growth areas</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="buttons mt-8">
        <Button className="btn-secondary flex-1">
          <Link href="/" className="flex w-full justify-center">
            <p className="text-sm font-semibold text-primary-200 text-center">
              Back to dashboard
            </p>
          </Link>
        </Button>

        <Button className="btn-secondary flex-1">
          <Link href={`/interview/${interviewId}/feedback`} className="flex w-full justify-center">
            <p className="text-sm font-semibold text-primary-200 text-center">
              Back to Feedback
            </p>
          </Link>
        </Button>

        <Button className="btn-primary flex-1">
          <Link
            href={`/interview/${interviewId}`}
            className="flex w-full justify-center"
          >
            <p className="text-sm font-semibold text-black text-center">
              Retake Interview
            </p>
          </Link>
        </Button>
      </div>
    </section>
  );
};

export default SummaryPage;
