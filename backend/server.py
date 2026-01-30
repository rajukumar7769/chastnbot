from fastapi import FastAPI, APIRouter, HTTPException, status, Depends, WebSocket, WebSocketDisconnect, UploadFile, File, Form
from fastapi.security import HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from typing import List, Optional
from datetime import datetime, timedelta, timezone
import aiofiles
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

# Import models and utilities
from models import (
    User, UserCreate, UserLogin, UserResponse, Token, TokenData,
    Message, MessageCreate, MessageResponse,
    Conversation, ConversationCreate, ConversationResponse,
    OTPRequest, OTPVerify, OTPRecord,
    ProfileUpdate, MessageType, ConversationType
)
from auth import (
    hash_password, verify_password, create_access_token, decode_token,
    get_current_user, generate_otp, hash_otp, verify_otp
)
from websocket_manager import manager


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Collections
users_collection = db.users
messages_collection = db.messages
conversations_collection = db.conversations
otp_collection = db.otps

# Create the main app
app = FastAPI(title="Chat Builder API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


# Email service
async def send_otp_email(email: str, otp: str, purpose: str):
    """Send OTP via email."""
    try:
        # For now, just log the OTP (in production, use actual email service)
        logger.info(f"OTP for {email} ({purpose}): {otp}")
        # You can implement actual email sending here using SMTP
        return True
    except Exception as e:
        logger.error(f"Failed to send OTP email: {e}")
        return False


# ===== AUTH ENDPOINTS =====

@api_router.post("/auth/signup", response_model=dict)
async def signup(user_data: UserCreate):
    """Register a new user."""
    # Check if user exists
    existing_user = await users_collection.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    existing_username = await users_collection.find_one({"username": user_data.username})
    if existing_username:
        raise HTTPException(status_code=400, detail="Username already taken")
    
    # Create user
    user = User(
        email=user_data.email,
        username=user_data.username,
        display_name=user_data.display_name or user_data.username
    )
    
    user_dict = user.model_dump()
    user_dict["password_hash"] = hash_password(user_data.password)
    user_dict["created_at"] = user_dict["created_at"].isoformat()
    user_dict["updated_at"] = user_dict["updated_at"].isoformat()
    
    await users_collection.insert_one(user_dict)
    
    return {"message": "User created successfully", "user_id": user.id}


@api_router.post("/auth/login", response_model=Token)
async def login(credentials: UserLogin):
    """Login user."""
    user = await users_collection.find_one({"email": credentials.email})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Create access token
    token_data = {
        "user_id": user["id"],
        "email": user["email"]
    }
    access_token = create_access_token(token_data)
    
    # Update user status
    await users_collection.update_one(
        {"id": user["id"]},
        {"$set": {"is_online": True}}
    )
    
    # Prepare user response
    user_response = UserResponse(
        id=user["id"],
        email=user["email"],
        username=user["username"],
        display_name=user.get("display_name"),
        avatar=user.get("avatar"),
        about=user.get("about", "Hey there! I'm using Chat Builder"),
        is_online=True,
        last_seen=user.get("last_seen"),
        public_key=user.get("public_key")
    )
    
    return Token(access_token=access_token, user=user_response)


@api_router.post("/auth/otp/send")
async def send_otp(otp_request: OTPRequest):
    """Send OTP to email."""
    # Generate OTP
    otp = generate_otp()
    
    # Invalidate existing OTPs
    await otp_collection.update_many(
        {"email": otp_request.email, "purpose": otp_request.purpose, "is_used": False},
        {"$set": {"is_used": True}}
    )
    
    # Create OTP record
    otp_record = OTPRecord(
        email=otp_request.email,
        otp_hash=hash_otp(otp),
        purpose=otp_request.purpose,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=5)
    )
    
    otp_dict = otp_record.model_dump()
    otp_dict["created_at"] = otp_dict["created_at"].isoformat()
    otp_dict["expires_at"] = otp_dict["expires_at"].isoformat()
    
    await otp_collection.insert_one(otp_dict)
    
    # Send OTP email
    await send_otp_email(otp_request.email, otp, otp_request.purpose)
    
    return {"message": "OTP sent successfully"}


@api_router.post("/auth/otp/verify")
async def verify_otp_endpoint(otp_verify: OTPVerify):
    """Verify OTP."""
    otp_record = await otp_collection.find_one({
        "email": otp_verify.email,
        "purpose": otp_verify.purpose,
        "is_used": False
    })
    
    if not otp_record:
        raise HTTPException(status_code=400, detail="No valid OTP found")
    
    # Check expiry
    expires_at = datetime.fromisoformat(otp_record["expires_at"])
    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=400, detail="OTP has expired")
    
    # Check attempts
    if otp_record["attempts"] >= otp_record["max_attempts"]:
        raise HTTPException(status_code=400, detail="Maximum attempts exceeded")
    
    # Verify OTP
    if not verify_otp(otp_verify.otp, otp_record["otp_hash"]):
        # Increment attempts
        await otp_collection.update_one(
            {"id": otp_record["id"]},
            {"$inc": {"attempts": 1}}
        )
        remaining = otp_record["max_attempts"] - otp_record["attempts"] - 1
        raise HTTPException(status_code=400, detail=f"Invalid OTP. {remaining} attempts remaining")
    
    # Mark OTP as used
    await otp_collection.update_one(
        {"id": otp_record["id"]},
        {"$set": {"is_used": True}}
    )
    
    return {"message": "OTP verified successfully"}


@api_router.post("/auth/logout")
async def logout(current_user: dict = Depends(get_current_user)):
    """Logout user."""
    await users_collection.update_one(
        {"id": current_user["user_id"]},
        {"$set": {
            "is_online": False,
            "last_seen": datetime.now(timezone.utc).isoformat()
        }}
    )
    return {"message": "Logged out successfully"}


# ===== USER ENDPOINTS =====

@api_router.get("/users/me", response_model=UserResponse)
async def get_current_user_profile(current_user: dict = Depends(get_current_user)):
    """Get current user profile."""
    user = await users_collection.find_one({"id": current_user["user_id"]})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    return UserResponse(
        id=user["id"],
        email=user["email"],
        username=user["username"],
        display_name=user.get("display_name"),
        avatar=user.get("avatar"),
        about=user.get("about", "Hey there! I'm using Chat Builder"),
        is_online=user.get("is_online", False),
        last_seen=user.get("last_seen"),
        public_key=user.get("public_key")
    )


@api_router.put("/users/me", response_model=UserResponse)
async def update_profile(profile: ProfileUpdate, current_user: dict = Depends(get_current_user)):
    """Update user profile."""
    update_data = {k: v for k, v in profile.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await users_collection.update_one(
        {"id": current_user["user_id"]},
        {"$set": update_data}
    )
    
    user = await users_collection.find_one({"id": current_user["user_id"]})
    
    return UserResponse(
        id=user["id"],
        email=user["email"],
        username=user["username"],
        display_name=user.get("display_name"),
        avatar=user.get("avatar"),
        about=user.get("about", "Hey there! I'm using Chat Builder"),
        is_online=user.get("is_online", False),
        last_seen=user.get("last_seen"),
        public_key=user.get("public_key")
    )


@api_router.get("/users/search")
async def search_users(query: str, current_user: dict = Depends(get_current_user)):
    """Search users by username or email."""
    users = await users_collection.find({
        "$or": [
            {"username": {"$regex": query, "$options": "i"}},
            {"email": {"$regex": query, "$options": "i"}}
        ],
        "id": {"$ne": current_user["user_id"]}
    }).to_list(20)
    
    return [
        UserResponse(
            id=user["id"],
            email=user["email"],
            username=user["username"],
            display_name=user.get("display_name"),
            avatar=user.get("avatar"),
            about=user.get("about", ""),
            is_online=user.get("is_online", False),
            last_seen=user.get("last_seen"),
            public_key=user.get("public_key")
        )
        for user in users
    ]


# ===== CONVERSATION ENDPOINTS =====

@api_router.post("/conversations", response_model=ConversationResponse)
async def create_conversation(conv_data: ConversationCreate, current_user: dict = Depends(get_current_user)):
    """Create a new conversation."""
    # Add current user to members
    member_ids = list(set([current_user["user_id"]] + conv_data.member_ids))
    
    # For private chats, check if conversation already exists
    if conv_data.type == ConversationType.PRIVATE and len(member_ids) == 2:
        existing = await conversations_collection.find_one({
            "type": "private",
            "member_ids": {"$all": member_ids, "$size": 2}
        })
        if existing:
            # Return existing conversation
            members = await users_collection.find({"id": {"$in": existing["member_ids"]}}).to_list(100)
            return ConversationResponse(
                **existing,
                members=[UserResponse(**m) for m in members],
                unread_count=0
            )
    
    # Create new conversation
    conversation = Conversation(
        type=conv_data.type,
        name=conv_data.name,
        description=conv_data.description,
        created_by=current_user["user_id"],
        member_ids=member_ids
    )
    
    conv_dict = conversation.model_dump()
    conv_dict["created_at"] = conv_dict["created_at"].isoformat()
    conv_dict["updated_at"] = conv_dict["updated_at"].isoformat()
    
    await conversations_collection.insert_one(conv_dict)
    
    # Get members
    members = await users_collection.find({"id": {"$in": member_ids}}).to_list(100)
    
    return ConversationResponse(
        **conversation.model_dump(),
        members=[UserResponse(
            id=m["id"],
            email=m["email"],
            username=m["username"],
            display_name=m.get("display_name"),
            avatar=m.get("avatar"),
            about=m.get("about", ""),
            is_online=m.get("is_online", False),
            last_seen=m.get("last_seen"),
            public_key=m.get("public_key")
        ) for m in members],
        unread_count=0
    )


@api_router.get("/conversations", response_model=List[ConversationResponse])
async def get_conversations(current_user: dict = Depends(get_current_user)):
    """Get all conversations for current user."""
    conversations = await conversations_collection.find({
        "member_ids": current_user["user_id"],
        "is_active": True
    }).sort("updated_at", -1).to_list(100)
    
    result = []
    for conv in conversations:
        # Get members
        members = await users_collection.find({"id": {"$in": conv["member_ids"]}}).to_list(100)
        
        # Get last message
        last_message = await messages_collection.find_one(
            {"conversation_id": conv["id"], "is_deleted": False},
            sort=[("created_at", -1)]
        )
        
        result.append(ConversationResponse(
            **conv,
            members=[UserResponse(
                id=m["id"],
                email=m["email"],
                username=m["username"],
                display_name=m.get("display_name"),
                avatar=m.get("avatar"),
                about=m.get("about", ""),
                is_online=m.get("is_online", False),
                last_seen=m.get("last_seen"),
                public_key=m.get("public_key")
            ) for m in members],
            last_message=Message(**last_message) if last_message else None,
            unread_count=0
        ))
    
    return result


@api_router.get("/conversations/{conversation_id}/messages", response_model=List[MessageResponse])
async def get_messages(
    conversation_id: str,
    limit: int = 50,
    before: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    """Get messages for a conversation."""
    # Check if user is member
    conversation = await conversations_collection.find_one({"id": conversation_id})
    if not conversation or current_user["user_id"] not in conversation["member_ids"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Build query
    query = {"conversation_id": conversation_id, "is_deleted": False}
    if before:
        before_msg = await messages_collection.find_one({"id": before})
        if before_msg:
            query["created_at"] = {"$lt": before_msg["created_at"]}
    
    # Get messages
    messages = await messages_collection.find(query).sort("created_at", -1).limit(limit).to_list(limit)
    messages.reverse()  # Return in chronological order
    
    # Get senders
    sender_ids = list(set(m["sender_id"] for m in messages))
    senders = await users_collection.find({"id": {"$in": sender_ids}}).to_list(100)
    senders_map = {s["id"]: s for s in senders}
    
    result = []
    for msg in messages:
        sender = senders_map.get(msg["sender_id"])
        result.append(MessageResponse(
            **msg,
            sender=UserResponse(
                id=sender["id"],
                email=sender["email"],
                username=sender["username"],
                display_name=sender.get("display_name"),
                avatar=sender.get("avatar"),
                about=sender.get("about", ""),
                is_online=sender.get("is_online", False),
                last_seen=sender.get("last_seen"),
                public_key=sender.get("public_key")
            ) if sender else None
        ))
    
    return result


# ===== WEBSOCKET ENDPOINT =====

@app.websocket("/ws/chat/{conversation_id}")
async def websocket_endpoint(websocket: WebSocket, conversation_id: str, token: str):
    """WebSocket endpoint for real-time chat."""
    try:
        # Verify token
        payload = decode_token(token)
        user_id = payload["user_id"]
        
        # Verify user is member of conversation
        conversation = await conversations_collection.find_one({"id": conversation_id})
        if not conversation or user_id not in conversation["member_ids"]:
            await websocket.close(code=1008)
            return
        
        # Connect
        await manager.connect(websocket, user_id, conversation_id)
        
        # Update user status
        await users_collection.update_one(
            {"id": user_id},
            {"$set": {"is_online": True}}
        )
        await manager.update_user_status(user_id, True)
        
        try:
            while True:
                data = await websocket.receive_json()
                msg_type = data.get("type")
                
                if msg_type == "message.send":
                    # Create message
                    message = Message(
                        conversation_id=conversation_id,
                        sender_id=user_id,
                        content=data["content"],
                        message_type=data.get("message_type", "text"),
                        reply_to=data.get("reply_to"),
                        encrypted_keys=data.get("encrypted_keys"),
                        content_iv=data.get("content_iv")
                    )
                    
                    msg_dict = message.model_dump()
                    msg_dict["created_at"] = msg_dict["created_at"].isoformat()
                    
                    await messages_collection.insert_one(msg_dict)
                    
                    # Update conversation
                    await conversations_collection.update_one(
                        {"id": conversation_id},
                        {"$set": {"updated_at": datetime.now(timezone.utc).isoformat()}}
                    )
                    
                    # Get sender info
                    sender = await users_collection.find_one({"id": user_id})
                    
                    # Broadcast to conversation
                    await manager.broadcast_to_conversation(
                        {
                            "type": "message.new",
                            "data": {
                                **msg_dict,
                                "sender": {
                                    "id": sender["id"],
                                    "username": sender["username"],
                                    "display_name": sender.get("display_name"),
                                    "avatar": sender.get("avatar")
                                }
                            }
                        },
                        conversation_id
                    )
                
                elif msg_type == "typing":
                    await manager.send_typing_indicator(
                        conversation_id,
                        user_id,
                        data.get("is_typing", False)
                    )
                
                elif msg_type == "message.read":
                    # Update message status
                    message_ids = data.get("message_ids", [])
                    await messages_collection.update_many(
                        {"id": {"$in": message_ids}},
                        {"$set": {f"statuses.{user_id}": "read"}}
                    )
                    
                    # Broadcast read status
                    await manager.broadcast_to_conversation(
                        {
                            "type": "message.read",
                            "data": {
                                "message_ids": message_ids,
                                "user_id": user_id
                            }
                        },
                        conversation_id
                    )
        
        except WebSocketDisconnect:
            pass
    
    finally:
        manager.disconnect(websocket, user_id, conversation_id)
        
        # Update user status
        await users_collection.update_one(
            {"id": user_id},
            {"$set": {
                "is_online": False,
                "last_seen": datetime.now(timezone.utc).isoformat()
            }}
        )
        await manager.update_user_status(user_id, False, datetime.now(timezone.utc).isoformat())


# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
