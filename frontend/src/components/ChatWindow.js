import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { conversationAPI } from '../services/api';
import websocketService from '../services/websocket';
import { toast } from 'sonner';
import { Send, Smile, Paperclip, MoreVertical, Phone, Video, User as UserIcon, Loader2 } from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';

const MessageBubble = ({ message, isOwn, sender }) => {
  const formatTime = (date) => {
    return format(new Date(date), 'HH:mm');
  };

  return (
    <div
      className={`flex items-end gap-2 mb-4 fade-in ${
        isOwn ? 'flex-row-reverse' : 'flex-row'
      }`}
      data-testid={`message-${message.id}`}
    >
      {!isOwn && (
        <div className="flex-shrink-0">
          {sender?.avatar ? (
            <img
              src={sender.avatar}
              alt={sender.display_name}
              className="w-8 h-8 rounded-full object-cover"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
              <UserIcon className="w-4 h-4 text-primary" />
            </div>
          )}
        </div>
      )}

      <div className={`max-w-[70%] ${
        isOwn ? 'message-bubble-sent' : 'message-bubble-received'
      } p-4`}>
        {!isOwn && (
          <p className="text-xs font-semibold mb-1 opacity-70">
            {sender?.display_name || sender?.username}
          </p>
        )}
        <p className="break-words whitespace-pre-wrap">{message.content}</p>
        <div className={`flex items-center gap-2 mt-2 text-xs ${
          isOwn ? 'text-primary-foreground/70' : 'text-muted-foreground'
        }`}>
          <span>{formatTime(message.created_at)}</span>
          {message.is_edited && <span>• Edited</span>}
        </div>
      </div>
    </div>
  );
};

const ChatWindow = ({ conversation }) => {
  const { user, token } = useAuth();
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    if (conversation) {
      loadMessages();
      connectWebSocket();
    }

    return () => {
      if (websocketService) {
        websocketService.disconnect();
      }
    };
  }, [conversation]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadMessages = async () => {
    try {
      setLoading(true);
      const response = await conversationAPI.getMessages(conversation.id, { limit: 50 });
      setMessages(response.data);
    } catch (error) {
      console.error('Failed to load messages:', error);
      toast.error('Failed to load messages');
    } finally {
      setLoading(false);
    }
  };

  const connectWebSocket = () => {
    websocketService.connect(conversation.id, token);

    websocketService.on('message.new', (data) => {
      setMessages((prev) => [...prev, data]);
    });

    websocketService.on('typing', (data) => {
      if (data.user_id !== user?.id) {
        setTyping(data.is_typing);
      }
    });

    websocketService.on('message.read', (data) => {
      // Update message read status
      setMessages((prev) =>
        prev.map((msg) =>
          data.message_ids.includes(msg.id)
            ? { ...msg, statuses: { ...msg.statuses, [data.user_id]: 'read' } }
            : msg
        )
      );
    });
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || sending) return;

    try {
      setSending(true);
      websocketService.sendMessage(newMessage.trim());
      setNewMessage('');
      websocketService.sendTyping(false);
    } catch (error) {
      console.error('Failed to send message:', error);
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleTyping = (e) => {
    setNewMessage(e.target.value);

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Send typing indicator
    websocketService.sendTyping(true);

    // Stop typing after 3 seconds of inactivity
    typingTimeoutRef.current = setTimeout(() => {
      websocketService.sendTyping(false);
    }, 3000);
  };

  const getConversationTitle = () => {
    if (conversation.type === 'group') {
      return conversation.name || 'Group Chat';
    }
    const otherUser = conversation.members.find(m => m.id !== user?.id);
    return otherUser?.display_name || otherUser?.username || 'Unknown User';
  };

  const getConversationAvatar = () => {
    if (conversation.type === 'group') {
      return conversation.avatar;
    }
    const otherUser = conversation.members.find(m => m.id !== user?.id);
    return otherUser?.avatar;
  };

  const getOnlineStatus = () => {
    if (conversation.type === 'group') return 'Group';
    const otherUser = conversation.members.find(m => m.id !== user?.id);
    if (otherUser?.is_online) return 'Online';
    if (otherUser?.last_seen) {
      const lastSeen = new Date(otherUser.last_seen);
      if (isToday(lastSeen)) return `Last seen at ${format(lastSeen, 'HH:mm')}`;
      if (isYesterday(lastSeen)) return 'Last seen yesterday';
      return `Last seen ${format(lastSeen, 'MMM dd')}`;
    }
    return 'Offline';
  };

  if (!conversation) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background" data-testid="no-conversation-selected">
        <div className="text-center">
          <div className="clay-card bg-card rounded-full p-8 inline-block mb-6">
            <UserIcon className="w-16 h-16 text-muted-foreground" />
          </div>
          <h2 className="text-2xl font-heading font-bold mb-2">No Conversation Selected</h2>
          <p className="text-muted-foreground">Choose a conversation to start chatting</p>
        </div>
      </div>
    );
  }

  const avatar = getConversationAvatar();

  return (
    <div className="flex-1 flex flex-col h-full" data-testid="chat-window">
      {/* Header */}
      <div className="clay-card bg-card p-4 border-b border-border/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {avatar ? (
              <img
                src={avatar}
                alt="Avatar"
                className="w-12 h-12 rounded-full object-cover"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
                <UserIcon className="w-6 h-6 text-primary" />
              </div>
            )}
            <div>
              <h2 className="font-heading font-bold text-lg" data-testid="conversation-title">
                {getConversationTitle()}
              </h2>
              <p className="text-sm text-muted-foreground" data-testid="conversation-status">
                {typing ? 'typing...' : getOnlineStatus()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              className="p-3 clay-card bg-card rounded-full hover:scale-105 transition-all"
              data-testid="voice-call-button"
            >
              <Phone className="w-5 h-5" />
            </button>
            <button
              className="p-3 clay-card bg-card rounded-full hover:scale-105 transition-all"
              data-testid="video-call-button"
            >
              <Video className="w-5 h-5" />
            </button>
            <button
              className="p-3 clay-card bg-card rounded-full hover:scale-105 transition-all"
              data-testid="more-options-button"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 bg-background" data-testid="messages-container">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-muted-foreground">No messages yet. Start the conversation!</p>
          </div>
        ) : (
          <>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                isOwn={message.sender_id === user?.id}
                sender={message.sender}
              />
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input */}
      <div className="clay-card bg-card p-4 border-t border-border/50">
        <form onSubmit={handleSendMessage} className="flex items-end gap-3" data-testid="message-form">
          <button
            type="button"
            className="p-3 clay-card bg-background rounded-full hover:scale-105 transition-all flex-shrink-0"
            data-testid="attach-button"
          >
            <Paperclip className="w-5 h-5 text-muted-foreground" />
          </button>

          <div className="flex-1 relative">
            <textarea
              value={newMessage}
              onChange={handleTyping}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e);
                }
              }}
              placeholder="Type a message..."
              rows={1}
              className="w-full px-4 py-3 pr-12 clay-input rounded-2xl bg-background border-none focus:ring-2 focus:ring-primary/50 transition-all resize-none"
              data-testid="message-input"
            />
            <button
              type="button"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 hover:scale-110 transition-all"
              data-testid="emoji-button"
            >
              <Smile className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          <button
            type="submit"
            disabled={!newMessage.trim() || sending}
            className="p-4 bg-primary text-primary-foreground rounded-full shadow-[8px_8px_16px_0px_rgba(0,0,0,0.15),inset_-2px_-2px_4px_0px_rgba(0,0,0,0.2),inset_2px_2px_4px_0px_rgba(255,255,255,0.4)] hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
            data-testid="send-button"
          >
            {sending ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatWindow;
