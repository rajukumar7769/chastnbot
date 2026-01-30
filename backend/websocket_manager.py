from typing import Dict, Set, List
from fastapi import WebSocket
import json
import logging

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manage WebSocket connections for real-time chat."""
    
    def __init__(self):
        # user_id -> Set of WebSocket connections
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        # conversation_id -> Set of user_ids
        self.conversation_members: Dict[str, Set[str]] = {}
    
    async def connect(self, websocket: WebSocket, user_id: str, conversation_id: str):
        """Connect a user to a conversation."""
        await websocket.accept()
        
        # Add user connection
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)
        
        # Add user to conversation
        if conversation_id not in self.conversation_members:
            self.conversation_members[conversation_id] = set()
        self.conversation_members[conversation_id].add(user_id)
        
        logger.info(f"User {user_id} connected to conversation {conversation_id}")
    
    def disconnect(self, websocket: WebSocket, user_id: str, conversation_id: str):
        """Disconnect a user from a conversation."""
        # Remove user connection
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
        
        # Remove user from conversation
        if conversation_id in self.conversation_members:
            self.conversation_members[conversation_id].discard(user_id)
            if not self.conversation_members[conversation_id]:
                del self.conversation_members[conversation_id]
        
        logger.info(f"User {user_id} disconnected from conversation {conversation_id}")
    
    async def send_personal_message(self, message: dict, user_id: str):
        """Send a message to a specific user (all their connections)."""
        if user_id in self.active_connections:
            for connection in self.active_connections[user_id]:
                try:
                    await connection.send_json(message)
                except Exception as e:
                    logger.error(f"Error sending message to user {user_id}: {e}")
    
    async def broadcast_to_conversation(self, message: dict, conversation_id: str, exclude_user: str = None):
        """Broadcast a message to all users in a conversation."""
        if conversation_id not in self.conversation_members:
            return
        
        for user_id in self.conversation_members[conversation_id]:
            if exclude_user and user_id == exclude_user:
                continue
            await self.send_personal_message(message, user_id)
    
    async def send_typing_indicator(self, conversation_id: str, user_id: str, is_typing: bool):
        """Send typing indicator to conversation members."""
        message = {
            "type": "typing",
            "data": {
                "user_id": user_id,
                "is_typing": is_typing
            }
        }
        await self.broadcast_to_conversation(message, conversation_id, exclude_user=user_id)
    
    async def update_user_status(self, user_id: str, is_online: bool, last_seen: str = None):
        """Broadcast user status update to all their conversations."""
        message = {
            "type": "user.status",
            "data": {
                "user_id": user_id,
                "is_online": is_online,
                "last_seen": last_seen
            }
        }
        
        # Send to all users who have this user in their conversations
        for conversation_id, members in self.conversation_members.items():
            if user_id in members:
                await self.broadcast_to_conversation(message, conversation_id)
    
    def get_online_users(self) -> List[str]:
        """Get list of currently online user IDs."""
        return list(self.active_connections.keys())


# Global connection manager instance
manager = ConnectionManager()
