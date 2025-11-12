import { NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';

export async function GET() {
  try {
    const client = await clientPromise;
    const db = client.db();
    
    // Try to access the database
    await db.command({ ping: 1 });
    
    // Initialize GridFS bucket
    const bucket = db.collection('profileImages.files');
    await bucket.createIndex({ 'metadata.userId': 1 });

    return NextResponse.json({ 
      success: true, 
      message: 'MongoDB connection successful' 
    });
  } catch (error: any) {
    console.error('MongoDB connection error:', error);
    return NextResponse.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
}