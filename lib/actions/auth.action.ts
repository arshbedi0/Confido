"use server";

import { auth, db } from "@/firebase/admin";
import { cookies } from "next/headers";
import type { User, SignUpParams, SignInParams } from "@/types/user";
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { toast } from "sonner";

// Session duration (1 week)
const SESSION_DURATION = 60 * 60 * 24 * 7;

// Set session cookie
export async function setSessionCookie(idToken: string) {
  const cookieStore = await cookies();

  // Create session cookie
  const sessionCookie = await auth.createSessionCookie(idToken, {
    expiresIn: SESSION_DURATION * 1000, // milliseconds
  });

  // Set cookie in the browser
  cookieStore.set("session", sessionCookie, {
    maxAge: SESSION_DURATION,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    sameSite: "lax",
  });
}

export async function signUp(params: SignUpParams) {
  const { uid, name, email } = params;

  try {
    // check if user exists in db
    const userRecord = await db.collection("users").doc(uid).get();
    if (userRecord.exists) {
      // For Google sign-in, if user exists, just return success
      return {
        success: true,
        message: "User already exists.",
      };
    }

    // save user to db
    await db.collection("users").doc(uid).set({
      name,
      email,
      createdAt: new Date().toISOString(),
      // profileURL,
      // resumeURL,
    });

    return {
      success: true,
      message: "Account created successfully. Please sign in.",
    };
  } catch (error: any) {
    console.error("Error creating user:", error);

    // Handle Firebase specific errors
    if (error.code === "auth/email-already-exists") {
      return {
        success: false,
        message: "This email is already in use",
      };
    }

    return {
      success: false,
      message: "Failed to create account. Please try again.",
    };
  }
}

export async function signIn(params: SignInParams) {
  const { email, idToken } = params;

  try {
    const userRecord = await auth.getUserByEmail(email);
    if (!userRecord) {
      return {
        success: false,
        message: "User does not exist. Create an account.",
      };
    }

    await setSessionCookie(idToken);

    return {
      success: true,
      message: "Signed in successfully.",
    };
  } catch (error: any) {
    console.error("Sign in error:", error);

    return {
      success: false,
      message: "Failed to log into account. Please try again.",
    };
  }
}

// Sign out user by clearing the session cookie
export async function signOut() {
  const cookieStore = await cookies();

  cookieStore.delete("session");
}

// Get current user from session cookie
export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies();

  const sessionCookie = cookieStore.get("session")?.value;
  if (!sessionCookie) return null;

  try {
    const decodedClaims = await auth.verifySessionCookie(sessionCookie, true);

    // get user info from db
    const userRecord = await db
      .collection("users")
      .doc(decodedClaims.uid)
      .get();
    if (!userRecord.exists) return null;

    return {
      ...userRecord.data(),
      id: userRecord.id,
    } as User;
  } catch (error) {
    console.log(error);

    // Invalid or expired session
    return null;
  }
}

// Check if user is authenticated
export async function isAuthenticated() {
  const user = await getCurrentUser();
  return !!user;
}

const handleGoogleSignIn = async () => {
  try {
    setIsLoading(true);
    const provider = new GoogleAuthProvider();

    // Sign in with Google popup
    const result = await signInWithPopup(auth, provider);
    const user = result.user;

    // Get ID token
    const idToken = await user.getIdToken();

    if (!idToken) {
      toast.error("Google sign in failed. Please try again.");
      setIsLoading(false);
      return;
    }

    // Always try to create user first (will handle existing users gracefully)
    const signUpResult = await signUp({
      uid: user.uid,
      name: user.displayName || "User",
      email: user.email!,
      password: "", // No password for Google auth
    });

    console.log("Sign up result:", signUpResult);

    // Now sign in the user (works for both new and existing users)
    const signInResult = await signIn({
      email: user.email!,
      idToken,
    });

    console.log("Sign in result:", signInResult);

    if (!signInResult?.success) {
      toast.error(signInResult?.message || "Failed to sign in");
      setIsLoading(false);
      return;
    }

    toast.success("Signed in with Google successfully!");
    setIsLoading(false);

    // Force a hard redirect to ensure session is recognized
    window.location.href = "/";
  } catch (error: any) {
    console.error("Google sign in error:", error);

    if (error.code === "auth/popup-closed-by-user") {
      toast.error("Sign in cancelled");
    } else if (error.code === "auth/popup-blocked") {
      toast.error("Popup blocked. Please allow popups for this site.");
    } else {
      toast.error("Failed to sign in with Google. Please try again.");
    }
    setIsLoading(false);
  }
};

const handleEmailSignIn = async (data: { email: string; password: string }) => {
  const { email, password } = data;

  const userCredential = await signInWithEmailAndPassword(
    auth,
    email,
    password
  );

  const idToken = await userCredential.user.getIdToken();

  if (!idToken) {
    toast.error("Sign in Failed. Please try again.");
    setIsLoading(false);
    return;
  }

  const signInResult = await signIn({
    email,
    idToken,
  });

  if (!signInResult?.success) {
    toast.error(signInResult?.message || "Failed to sign in");
    setIsLoading(false);
    return;
  }

  toast.success("Signed in successfully.");
  setIsLoading(false);

  // Use window.location for hard redirect
  window.location.href = "/";
};
function setIsLoading(arg0: boolean) {
  throw new Error("Function not implemented.");
}

