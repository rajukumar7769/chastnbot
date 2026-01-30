from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime, timezone
from enum import Enum
import uuid


class MessageType(str, Enum):
    TEXT = "text"
    IMAGE = "image"
    VIDEO = "video"
    AUDIO = "audio"
    DOCUMENT = "document"
    VOICE = "voice"
    SYSTEM = "system"


class ConversationType(str, Enum):
    PRIVATE = "private"
    GROUP = "group"


class MessageStatus(str, Enum):
    SENT = "sent"
    DELIVERED = "delivered"
    READ = "read"


# User Models
class UserBase(BaseModel):
    email: EmailStr
    username: str
    display_name: Optional[str] = None


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class User(UserBase):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    avatar: Optional[str] = None
    about: str = "Hey there! I'm using Chat Builder"
    public_key: Optional[str] = None
    is_online: bool = False
    last_seen: Optional[datetime] = None
    theme: str = "system"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class UserResponse(BaseModel):
    id: str
    email: str
    username: str
    display_name: Optional[str]
    avatar: Optional[str]
    about: str
    is_online: bool
    last_seen: Optional[datetime]
    public_key: Optional[str]


# OTP Models
class OTPRequest(BaseModel):
    email: EmailStr
    purpose: str = "signup"  # signup, login, reset


class OTPVerify(BaseModel):
    email: EmailStr
    otp: str
    purpose: str = "signup"


class OTPRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: str
    otp_hash: str
    purpose: str
    attempts: int = 0
    max_attempts: int = 3
    expires_at: datetime
    is_used: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


# Auth Models
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class TokenData(BaseModel):
    user_id: str
    email: str


# Message Models
class MessageCreate(BaseModel):
    conversation_id: str
    content: str
    message_type: MessageType = MessageType.TEXT
    reply_to: Optional[str] = None
    encrypted_keys: Optional[Dict[str, str]] = None
    content_iv: Optional[str] = None


class Message(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    conversation_id: str
    sender_id: str
    content: str
    message_type: MessageType = MessageType.TEXT
    reply_to: Optional[str] = None
    encrypted_keys: Optional[Dict[str, str]] = None
    content_iv: Optional[str] = None
    is_forwarded: bool = False
    is_edited: bool = False
    is_deleted: bool = False
    deleted_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    edited_at: Optional[datetime] = None
    statuses: Optional[Dict[str, str]] = {}  # user_id: status


class MessageResponse(Message):
    sender: Optional[UserResponse] = None
    reply_to_message: Optional[Any] = None


# Conversation Models
class ConversationCreate(BaseModel):
    type: ConversationType
    name: Optional[str] = None
    description: Optional[str] = None
    member_ids: List[str]


class Conversation(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    type: ConversationType
    name: Optional[str] = None
    description: Optional[str] = None
    avatar: Optional[str] = None
    created_by: str
    member_ids: List[str] = []
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ConversationResponse(Conversation):
    members: List[UserResponse] = []
    last_message: Optional[Message] = None
    unread_count: int = 0


# Profile Models
class ProfileUpdate(BaseModel):
    display_name: Optional[str] = None
    about: Optional[str] = None
    avatar: Optional[str] = None
    theme: Optional[str] = None
    public_key: Optional[str] = None


# WebSocket Models
class WSMessage(BaseModel):
    type: str  # message.new, message.delete, typing, status, etc.
    data: Dict[str, Any]
