import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/actions/auth.action";
import ProfileForm from "@/components/ProfileForm";

const ProfilePage = async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  // Serialize user data to avoid passing Firestore Timestamp objects to client
  const serializedUser = {
    id: user.id,
    username: user.username || "",
    email: user.email || "",
    profileImageUrl: user.profileImageUrl || "",
  };

  return (
    <section className="section-feedback">
      <div className="flex flex-row justify-center mb-8">
        <h1 className="text-4xl font-semibold">My Profile</h1>
      </div>

      <ProfileForm user={serializedUser} />

      <div className="buttons mt-8">
        <Link href="/" className="w-full">
          <button className="btn-secondary w-full">
            <p className="text-sm font-semibold text-primary-200 text-center">
              Back to Dashboard
            </p>
          </button>
        </Link>
      </div>
    </section>
  );
};

export default ProfilePage;
