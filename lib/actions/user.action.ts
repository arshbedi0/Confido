"use server";

import { db } from "@/firebase/admin";
import { getBaseUrl } from "@/lib/utils";
import { cookies } from "next/headers";
import type { User } from "@/types/user";
import { getCurrentUser } from "./auth.action";
import { getInterviewsByUserId } from "./general.action";

export async function getProfileData() {
  try {
    // Add timeout to getCurrentUser
    const userPromise = Promise.race([
      getCurrentUser(),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Auth timeout')), 5000)
      )
    ]);

    const user = await userPromise;
    if (!user) {
      return {
        success: false,
        error: "Not authenticated"
      };
    }

    // Add timeout to getInterviewsByUserId
    const interviewsPromise = Promise.race([
      getInterviewsByUserId(user.id),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Interviews fetch timeout')), 5000)
      )
    ]);

    const interviews = await interviewsPromise;

    return {
      success: true,
      data: {
        user,
        interviews: interviews || []
      }
    };
  } catch (error: any) {
    console.error("Error fetching profile data:", {
      error,
      message: error.message,
      stack: error.stack
    });
    
    // Handle specific error types
    if (error.message === 'Auth timeout') {
      return {
        success: false,
        error: "Authentication request timed out. Please try again."
      };
    }
    
    if (error.message === 'Interviews fetch timeout') {
      return {
        success: false,
        error: "Failed to fetch interviews. Please refresh the page."
      };
    }
    
    if (error.code === 'auth/session-cookie-expired') {
      return {
        success: false,
        error: "Your session has expired. Please sign in again."
      };
    }

    return {
      success: false,
      error: error.message || "Failed to fetch profile data"
    };
  }
}

export async function uploadProfilePhoto(userId: string, file: File) {
  try {
    // Get the session cookie
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("session");
    
    if (!sessionCookie) {
      throw new Error("Not authenticated");
    }

    console.log("Starting profile photo upload for user:", userId);

    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${getBaseUrl()}/api/upload-profile-image`, {
      method: 'POST',
      body: formData,
      headers: {
        Cookie: `session=${sessionCookie.value}`
      },
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to upload profile photo');
    }

    return {
      success: true,
      url: result.url,
    };
  } catch (error: any) {
    console.error("Error uploading profile photo:", {
      error,
      message: error.message,
      stack: error.stack
    });
    
    return {
      success: false,
      error: error.message || "Failed to upload profile photo"
    };
  }
}

export async function updateUserProfile({
  username,
  email,
  profileImageUrl,
}: {
  username: string;
  email: string;
  profileImageUrl?: string;
}) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return {
        success: false,
        error: "Not authenticated",
      };
    }

    // Update user document in Firestore
    const userRef = db.collection("users").doc(user.id);
    const updateData: any = {
      username,
      email,
      updatedAt: new Date(),
    };

    if (profileImageUrl) {
      updateData.profileImageUrl = profileImageUrl;
    }

    await userRef.update(updateData);

    return {
      success: true,
    };
  } catch (error: any) {
    console.error("Error updating user profile:", error);
    return {
      success: false,
      error: error.message || "Failed to update profile",
    };
  }
}