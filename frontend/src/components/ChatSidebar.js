import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { conversationAPI } from '../services/api';
import { formatDistanceToNow } from 'date-fns';
import { MessageSquare, Search, Plus, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';

const ChatSidebar = ({ onSelectConversation, selectedConversation, onNewChat }) => {
  const { user } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async () => {
    try {
      const response = await conversationAPI.getAll();
      setConversations(response.data);
    } catch (error) {
      console.error('Failed to load conversations:', error);
      toast.error('Failed to load conversations');
    } finally {
      setLoading(false);
    }
  };

  const getConversationTitle = (conversation) => {
    if (conversation.type === 'group') {
      return conversation.name || 'Group Chat';
    }
    // For private chats, show the other user's name
    const otherUser = conversation.members.find(m => m.id !== user?.id);
    return otherUser?.display_name || otherUser?.username || 'Unknown User';
  };

  const getConversationAvatar = (conversation) => {
    if (conversation.type === 'group') {
      return conversation.avatar;
    }
    const otherUser = conversation.members.find(m => m.id !== user?.id);
    return otherUser?.avatar;
  };

  const getConversationOnlineStatus = (conversation) => {
    if (conversation.type === 'group') return false;
    const otherUser = conversation.members.find(m => m.id !== user?.id);
    return otherUser?.is_online || false;
  };

  const filteredConversations = conversations.filter((conv) => {
    const title = getConversationTitle(conv).toLowerCase();
    return title.includes(searchQuery.toLowerCase());
  });

  return (
    <div className="h-full flex flex-col bg-secondary/30 backdrop-blur-sm" data-testid="chat-sidebar">
      {/* Header */}
      <div className="p-6 border-b border-border/50">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-heading font-bold">Chats</h2>
          <button
            onClick={onNewChat}
            className="p-3 clay-card bg-card rounded-full hover:scale-105 active:clay-pressed transition-all"
            data-testid="new-chat-button"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full pl-12 pr-4 py-3 clay-input rounded-2xl bg-background border-none focus:ring-2 focus:ring-primary/50 transition-all"
            data-testid="search-conversations-input"
          />
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center p-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <MessageSquare className="w-16 h-16 text-muted-foreground mb-4 opacity-50" />
            <p className="text-muted-foreground">
              {searchQuery ? 'No conversations found' : 'No conversations yet'}
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              Start a new chat to get started
            </p>
          </div>
        ) : (
          <div className="space-y-2 p-4">
            {filteredConversations.map((conversation) => {
              const isSelected = selectedConversation?.id === conversation.id;
              const isOnline = getConversationOnlineStatus(conversation);
              const avatar = getConversationAvatar(conversation);

              return (
                <button
                  key={conversation.id}
                  onClick={() => onSelectConversation(conversation)}
                  className={`w-full p-4 rounded-2xl text-left transition-all duration-200 ${
                    isSelected
                      ? 'clay-pressed bg-card/50'
                      : 'clay-card bg-card hover:scale-[1.02]'
                  }`}
                  data-testid={`conversation-item-${conversation.id}`}
                >
                  <div className="flex items-start gap-3">
                    {/* Avatar */}
                    <div className="relative flex-shrink-0">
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
                      {isOnline && (
                        <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-card"></div>
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <h3 className="font-semibold truncate">
                          {getConversationTitle(conversation)}
                        </h3>
                        {conversation.last_message && (
                          <span className="text-xs text-muted-foreground flex-shrink-0">
                            {formatDistanceToNow(new Date(conversation.last_message.created_at), {
                              addSuffix: false,
                            })}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground truncate">
                        {conversation.last_message
                          ? conversation.last_message.content
                          : 'No messages yet'}
                      </p>
                    </div>

                    {/* Unread Badge */}
                    {conversation.unread_count > 0 && (
                      <div className="flex-shrink-0 bg-accent text-accent-foreground text-xs font-bold px-2 py-1 rounded-full">
                        {conversation.unread_count}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatSidebar;
