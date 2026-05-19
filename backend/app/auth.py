from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from .database import get_supabase

security = HTTPBearer()

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials:
        print("DEBUG: No credentials provided")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No credentials")
    
    token = credentials.credentials
    # print(f"DEBUG: Verifying token: {token[:10]}...") # avoid logging sensitive tokens completely, just prefix
    supabase = get_supabase()
    try:
        user_response = supabase.auth.get_user(token)
        if not user_response or not user_response.user:
            print("DEBUG: Invalid user response from Supabase")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
        return user_response.user
    except Exception as e:
         print(f"DEBUG: Auth error: {str(e)}")
         raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
