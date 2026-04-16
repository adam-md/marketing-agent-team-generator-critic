# Marketing Assistant SaaS

## Setup Instructions

1. **Backend**:
   - Navigate to `backend/`
   - Run `python -m venv venv`
   - Source the environment: `venv\Scripts\activate` (Windows) or `source venv/bin/activate` (Mac/Linux)
   - Install dependencies: `pip install -r requirements.txt`
   - Copy `.env.example` to `.env` and fill in credentials.

2. **Frontend**:
   - Navigate to `frontend/`
   - Run `npm install`
   - Copy `.env.example` to `.env` and fill in credentials.

3. **Database**:
   - Run the SQL script from the spec in your Supabase SQL Editor.

## Run Instructions

1. **Backend**:
   - `cd backend`
   - `uvicorn app.main:app --reload`
   - Runs on http://localhost:8000

2. **Frontend**:
   - `cd frontend`
   - `npm run dev`
   - Runs on http://localhost:5173

## How to Switch LLM Provider

Change the `LLM_PROVIDER` in `backend/.env` to either `gemini` or `groq`. No code changes are required. The embedding model will always remain `gemini`.
