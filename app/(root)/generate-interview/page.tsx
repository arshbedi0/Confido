"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useForm } from "react-hook-form";
import { auth } from "@/firebase/client";

interface FormValues {
  role: string;
  type: string;
  level: string;
  techstack: string;
  amount: string;
}

export default function GenerateInterviewPage() {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const form = useForm<FormValues>({
    defaultValues: {
      role: "",
      type: "technical",
      level: "junior",
      techstack: "",
      amount: "5"
    }
  });

  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) {
        setUserId(user.uid);
      } else {
        router.push('/sign-in');
      }
    });

    return () => unsubscribe();
  }, [router]);

  const onSubmit = async (data: FormValues) => {
    if (!userId) {
      toast.error("Please sign in first");
      router.push('/sign-in');
      return;
    }

    try {
      setLoading(true);
      const response = await fetch("/api/vapi/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...data,
          userid: userId,
          techstack: data.techstack.split(",").map(tech => tech.trim()),
          amount: parseInt(data.amount)
        }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error || "Failed to generate interview");
      }

      toast.success("Interview generated successfully!");
      router.push(`/interview/${result.interviewId}`);
    } catch (error: any) {
      console.error("Error generating interview:", error);
      toast.error(error.message || "Failed to generate interview");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <h2>Generate New Interview</h2>

      <div className="card-border max-w-2xl mx-auto w-full">
        <div className="card p-8">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 form">
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="label">Job Role</FormLabel>
                    <FormControl>
                      <Input
                        className="input"
                        placeholder="e.g. Frontend Developer"
                        {...field}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="label">Interview Type</FormLabel>
                    <FormControl>
                      <select
                        className="input"
                        {...field}
                      >
                        <option value="technical">Technical</option>
                        <option value="behavioral">Behavioral</option>
                        <option value="mixed">Mixed</option>
                      </select>
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="level"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="label">Experience Level</FormLabel>
                    <FormControl>
                      <select
                        className="input"
                        {...field}
                      >
                        <option value="junior">Junior</option>
                        <option value="mid">Mid-Level</option>
                        <option value="senior">Senior</option>
                      </select>
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="techstack"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="label">Tech Stack (comma-separated)</FormLabel>
                    <FormControl>
                      <Input
                        className="input"
                        placeholder="e.g. React, TypeScript, Node.js"
                        {...field}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="label">Number of Questions</FormLabel>
                    <FormControl>
                      <Input
                        className="input"
                        type="number"
                        min="1"
                        max="10"
                        {...field}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              <Button 
                type="submit" 
                className="btn w-full" 
                disabled={loading}
              >
                {loading ? "Generating..." : "Generate Interview"}
              </Button>
            </form>
          </Form>
        </div>
      </div>
    </div>
  );
}