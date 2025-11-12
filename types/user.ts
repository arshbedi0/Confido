export interface User {
  id: string;
  name?: string;
  username?: string;
  email: string;
  profileURL?: string;
  profileImageUrl?: string;
  resumeURL?: string;
}

export interface SignUpParams {
  uid: string;
  name: string;
  email: string;
}

export interface SignInParams {
  email: string;
  idToken: string;
}