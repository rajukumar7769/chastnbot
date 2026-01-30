import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import ChatSidebar from '../components/ChatSidebar';
import ChatWindow from '../components/ChatWindow';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { conversationAPI, userAPI } from '../services/api';
import { toast } from 'sonner';
import { Search, Loader2, User as UserIcon, LogOut, Settings, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const NewChatModal = ({ isOpen, onClose, onConversationCreated }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);

  const handleSearch = async (query) => {
    setSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      setSearching(true);
      const response = await userAPI.searchUsers(query);
      setSearchResults(response.data);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setSearching(false);
    }
  };

  const handleStartChat = async (userId) => {
    try {
      setCreating(true);
      const response = await conversationAPI.create({
        type: 'private',
        member_ids: [userId],
      });
      toast.success('Conversation created');
      onConversationCreated(response.data);
      onClose();
    } catch (error) {
      console.error('Failed to create conversation:', error);
      toast.error('Failed to create conversation');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="clay-card bg-card" data-testid="new-chat-modal">
        <DialogHeader>
          <DialogTitle className="text-2xl font-heading">New Chat</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search users by username or email..."
              className="w-full pl-12 pr-4 py-3 clay-input rounded-2xl bg-background border-none focus:ring-2 focus:ring-primary/50 transition-all"
              data-testid="search-users-input"
            />
          </div>

          <div className="max-h-[400px] overflow-y-auto space-y-2">
            {searching ? (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : searchResults.length === 0 ? (
              <p className="text-center text-muted-foreground p-8">
                {searchQuery.length < 2
                  ? 'Start typing to search users'
                  : 'No users found'}
              </p>
            ) : (
              searchResults.map((user) => (
                <button
                  key={user.id}
                  onClick={() => handleStartChat(user.id)}
                  disabled={creating}
                  className="w-full p-4 clay-card bg-card rounded-2xl hover:scale-[1.02] transition-all flex items-center gap-3 disabled:opacity-50"
                  data-testid={`user-search-result-${user.id}`}
                >
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.display_name}
                      className="w-12 h-12 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
                      <UserIcon className="w-6 h-6 text-primary" />
                    </div>
                  )}
                  <div className="flex-1 text-left">
                    <h3 className="font-semibold">{user.display_name || user.username}</h3>
                    <p className="text-sm text-muted-foreground">@{user.username}</p>
                  </div>
                  {user.is_online && (
                    <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const Chat = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
  };

  const handleConversationCreated = (conversation) => {
    setSelectedConversation(conversation);
  };

  return (
    <div className="h-screen flex flex-col" data-testid="chat-page">
      {/* Top Bar */}
      <div className="clay-card bg-card p-4 border-b border-border/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="clay-card bg-primary rounded-full p-2">
            <svg className="w-6 h-6 text-primary-foreground" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12c0 1.54.36 3 .97 4.29L2 22l5.71-.97C9 21.64 10.46 22 12 22c5.52 0 10-4.48 10-10S17.52 2 12 2zm0 18c-1.38 0-2.68-.29-3.86-.82l-.28-.13-2.82.48.48-2.82-.13-.28C4.79 14.68 4.5 13.38 4.5 12 4.5 7.86 7.86 4.5 12 4.5S19.5 7.86 19.5 12 16.14 19.5 12 19.5z"/>
            </svg>
          </div>
          <h1 className="text-xl font-heading font-bold">Chat Builder</h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            className="p-3 clay-card bg-card rounded-full hover:scale-105 transition-all"
            data-testid="theme-toggle"
          >
            {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          </button>

          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center gap-2 p-2 pr-4 clay-card bg-card rounded-full hover:scale-105 transition-all"
              data-testid="user-menu-button"
            >
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.display_name}
                  className="w-8 h-8 rounded-full object-cover"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                  <UserIcon className="w-4 h-4 text-primary" />
                </div>
              )}
              <span className="font-medium">{user?.display_name || user?.username}</span>
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-56 clay-card bg-card rounded-2xl p-2 shadow-xl z-50">
                <button
                  className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/50 transition-all text-left"
                  data-testid="profile-settings-button"
                >
                  <Settings className="w-5 h-5" />
                  <span>Settings</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-destructive/10 text-destructive transition-all text-left"
                  data-testid="logout-button"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex overflow-hidden">
        <div className="w-full md:w-96 border-r border-border/50">
          <ChatSidebar
            onSelectConversation={setSelectedConversation}
            selectedConversation={selectedConversation}
            onNewChat={() => setShowNewChatModal(true)}
          />
        </div>
        <div className="flex-1 hidden md:flex">
          <ChatWindow conversation={selectedConversation} />
        </div>
      </div>

      {/* New Chat Modal */}
      <NewChatModal
        isOpen={showNewChatModal}
        onClose={() => setShowNewChatModal(false)}
        onConversationCreated={handleConversationCreated}
      />
    </div>
  );
};

export default Chat;
