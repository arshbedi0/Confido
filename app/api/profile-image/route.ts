import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/actions/auth.action";
import { uploadToCloudinary, deleteFromCloudinary } from "@/lib/cloudinary";
import { db } from "@/firebase/admin";
import { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        port: "",
      },
    ],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    // Validate file type
    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "File must be an image" },
        { status: 400 }
      );
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File size must be less than 5MB" },
        { status: 400 }
      );
    }

    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Get user's existing profile to delete old image if exists
    const userDoc = await db.collection("users").doc(user.id).get();
    const userData = userDoc.data();
    const oldPublicId = userData?.cloudinaryPublicId;

    // Upload to Cloudinary
    const result = await uploadToCloudinary(buffer, `profile-images/${user.id}`);

    // Delete old image from Cloudinary if it exists
    if (oldPublicId) {
      await deleteFromCloudinary(oldPublicId);
    }

    // Update user document with new image URL and public_id
    await db.collection("users").doc(user.id).update({
      profileImageUrl: result.secure_url,
      cloudinaryPublicId: result.public_id,
      updatedAt: new Date(),
    });

    return NextResponse.json({
      success: true,
      imageUrl: result.secure_url,
    });
  } catch (error: any) {
    console.error("Error uploading profile image:", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload image" },
      { status: 500 }
    );
  }
}
