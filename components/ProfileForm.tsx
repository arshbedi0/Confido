"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateUserProfile } from "@/lib/actions/user.action";

interface ProfileFormProps {
  user: {
    id: string;
    username: string;
    email: string;
    profileImageUrl?: string;
  };
}

const ProfileForm = ({ user }: ProfileFormProps) => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [username, setUsername] = useState(user.username || "");
  const [email, setEmail] = useState(user.email || "");
  const [profileImageUrl, setProfileImageUrl] = useState(
    user.profileImageUrl || ""
  );
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const handleImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size must be less than 5MB");
      return;
    }

    setIsUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/profile-image", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to upload image");
      }

      const data = await response.json();
      setProfileImageUrl(data.imageUrl);
      toast.success("Profile photo updated successfully!");
    } catch (error) {
      console.error("Error uploading image:", error);
      toast.error("Failed to upload image");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const result = await updateUserProfile({
        username,
        email,
        profileImageUrl,
      });

      if (result.success) {
        toast.success("Profile updated successfully!");
        router.refresh();
      } else {
        toast.error(result.error || "Failed to update profile");
      }
    } catch (error) {
      console.error("Error updating profile:", error);
      toast.error("Failed to update profile");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="profile-form space-y-6 max-w-2xl">
      {/* Profile Photo Section */}
      <div className="profile-photo-section">
        <div className="flex flex-col items-center space-y-4">
          <div className="relative w-32 h-32 rounded-full overflow-hidden border-4 border-primary-200/30 bg-dark-200">
            {profileImageUrl ? (
              <Image
                src={profileImageUrl}
                alt={username}
                fill
                className="object-cover"
                priority
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-primary-200/10">
                <span className="text-primary-200 text-sm font-semibold">
                  No Photo
                </span>
              </div>
            )}
          </div>

          <label className="relative cursor-pointer">
            <div className="btn-secondary py-2 px-4 text-center">
              <span className="text-sm font-semibold text-primary-200">
                {isUploadingImage ? "Uploading..." : "Change Photo"}
              </span>
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              disabled={isUploadingImage}
              className="hidden"
            />
          </label>
          <p className="text-xs text-primary-200/60">
            JPG, PNG or GIF (max 5MB)
          </p>
        </div>
      </div>

      {/* Username Field */}
      <div className="form-group">
        <label htmlFor="username" className="block text-sm font-semibold text-primary-200 mb-2">
          Username
        </label>
        <input
          id="username"
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Enter your username"
          className="w-full px-4 py-3 bg-dark-200/50 border border-primary-200/20 rounded-lg text-light-100 placeholder:text-primary-200/40 focus:outline-none focus:border-primary-200 transition"
          disabled={isLoading}
        />
      </div>

      {/* Email Field */}
      <div className="form-group">
        <label htmlFor="email" className="block text-sm font-semibold text-primary-200 mb-2">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter your email"
          className="w-full px-4 py-3 bg-dark-200/50 border border-primary-200/20 rounded-lg text-light-100 placeholder:text-primary-200/40 focus:outline-none focus:border-primary-200 transition"
          disabled={isLoading}
        />
      </div>

      {/* Submit Button */}
      <div className="flex gap-4 pt-6">
        <button
          type="submit"
          disabled={isLoading || isUploadingImage}
          className="flex-1 btn-primary py-3 rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          <span className="text-sm font-semibold text-dark-200">
            {isLoading ? "Saving..." : "Save Changes"}
          </span>
        </button>
      </div>
    </form>
  );
};

export default ProfileForm;
