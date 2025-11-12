interface User {
  id: string;
  name: string;
  email: string;
  profileURL?: string;
  resumeURL?: string;
}

interface SignUpParams {
  uid: string;
  name: string;
  email: string;
}

interface SignInParams {
  email: string;
  idToken: string;
}