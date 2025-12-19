# Confido - AI Mock Interviews Platform

An interactive AI-powered mock interview platform built with Next.js that helps users practice job interviews with real-time feedback and emotion detection.

![GitHub](https://img.shields.io/badge/GitHub-arshbedi0-blue?logo=github)
![Next.js](https://img.shields.io/badge/Next.js-15.2.2-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)

https://github.com/user-attachments/assets/a664a827-c6bf-4df6-8048-8e8d483eb0b2



## 🌟 Features

- **AI-Powered Interviews**: Generated interview questions using Google's Generative AI
- **Real-Time Feedback**: Instant feedback on responses with sentiment analysis
- **Face Emotion Detection**: Monitor facial expressions during interviews using face-api.js
- **Voice Integration**: Voice-based interviews powered by Vapi AI
- **User Authentication**: Secure sign-in/sign-up with Firebase
- **Interview History**: Track and review past interviews
- **Performance Summary**: Detailed feedback and performance metrics
- **Profile Management**: Customize user profiles with image uploads via Cloudinary

## 🛠️ Tech Stack

### Frontend
- **Framework**: Next.js 15.2.2
- **Language**: TypeScript
- **Styling**: Tailwind CSS, PostCSS
- **UI Components**: Shadcn/ui, Radix UI
- **Notifications**: Sonner
- **Icons**: Lucide React

### Backend
- **Database**: MongoDB
- **Authentication**: Firebase Admin SDK
- **AI/ML**: 
  - Google Generative AI (Gemma-3-12b)
  - Grok API
  - Vapi AI (Voice)
- **Image Storage**: Cloudinary
- **Emotion Detection**: Face-api.js

### APIs & Services
- Firebase (Authentication & Admin)
- Google Generative AI API
- Grok API
- Vapi AI Web SDK
- Cloudinary API

## 📋 Prerequisites

- Node.js 18+ and npm/yarn
- MongoDB account and connection string
- Firebase project
- Cloudinary account
- API keys for:
  - Google Generative AI
  - Grok API
  - Vapi AI

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/arshbedi0/Confido.git
cd Confido
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Set Up Environment Variables

Create a `.env.local` file in the root directory with the following variables:

```env
# Firebase Configuration
FIREBASE_PROJECT_ID=your_project_id
FIREBASE_CLIENT_EMAIL=your_client_email
FIREBASE_PRIVATE_KEY=your_private_key

# API Keys
GOOGLE_GENERATIVE_AI_API_KEY=your_google_api_key
GOOGLE_GENERATIVE_AI_MODEL=gemma-3-12b-it
GROK_API_KEY=your_grok_api_key
NEXT_PUBLIC_VAPI_WEB_TOKEN=your_vapi_token
NEXT_PUBLIC_VAPI_WORKFLOW_ID=your_vapi_workflow_id

# Database
MONGODB_URI=your_mongodb_connection_string

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

### 4. Download Face-API Models

The application requires face detection models. Run:

```bash
npm run download-models
# or
powershell -File scripts/download_faceapi_models.ps1
```

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the application.

## 📁 Project Structure

```
ai_mock_interviews/
├── app/                    # Next.js App Router
│   ├── (auth)/            # Authentication pages
│   │   ├── sign-in/
│   │   └── sign-up/
│   ├── (root)/            # Main application routes
│   │   ├── generate-interview/
│   │   ├── interview/
│   │   ├── profile/
│   │   └── [id]/          # Interview details
│   └── api/               # API routes
│       ├── feedback/
│       ├── generate-interview/
│       ├── summary/
│       └── vapi/
├── components/            # React components
│   ├── Agent.tsx
│   ├── VoiceInterview.tsx
│   ├── FaceEmotionDetector.tsx
│   └── ui/               # Shadcn UI components
├── lib/                   # Utility functions & SDKs
│   ├── mongodb.ts
│   ├── cloudinary.ts
│   ├── vapi.sdk.ts
│   └── actions/          # Server actions
├── types/                # TypeScript type definitions
├── public/               # Static assets
└── scripts/              # Utility scripts
```

## 🎯 Usage

### Create an Interview

1. Sign up or log in
2. Go to "Generate Interview"
3. Select a topic/technology
4. Start the interview and allow camera/microphone access
5. Respond to AI-generated questions
6. Get instant feedback and performance summary

### View Interview History

- Navigate to your profile
- View all past interviews
- Click on any interview to see detailed feedback
- Review emotion detection results

## 📊 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/generate-interview` | POST | Generate new interview questions |
| `/api/feedback/[id]` | GET | Get interview feedback |
| `/api/summary/[id]` | GET | Get interview summary |
| `/api/vapi/generate` | POST | Generate Vapi workflow |
| `/api/profile-image` | POST | Upload profile image |

## 🔐 Environment Setup

Refer to `.env.local` template for required environment variables. Make sure to:
- Never commit `.env.local` to version control
- Keep API keys and sensitive data secure
- Use environment-specific variables for different deployment stages

## 🧪 Scripts

```bash
# Development
npm run dev              # Start development server

# Production
npm run build           # Build for production
npm start              # Start production server

# Code Quality
npm run lint           # Run ESLint

# Testing & Utilities
npm run check-faceapi-models    # Verify face detection models
npm run test-mongodb            # Test MongoDB connection
```

## 🤝 Contributing

Contributions are welcome! Feel free to:
1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 👤 Author

**Arsh Bedi**
- GitHub: [@arshbedi0](https://github.com/arshbedi0)
- Repository: [Confido](https://github.com/arshbedi0/Confido)

## 📧 Support

For issues, questions, or feedback, please:
- Open an issue on [GitHub Issues](https://github.com/arshbedi0/Confido/issues)
- Check existing documentation and discussions

## 🙏 Acknowledgments

- Next.js team for the excellent framework
- Firebase for authentication services
- Google AI for Generative AI capabilities
- Vapi AI for voice integration
- All contributors and users of this project

---

**Last Updated**: December 2025
