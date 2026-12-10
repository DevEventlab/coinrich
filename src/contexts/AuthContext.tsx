
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useUser, useAuth as useClerkAuth } from '@clerk/react';

interface AuthContextType {
  user: any | null;
  loading: boolean;
  signOut: () => Promise<void>;
  supabaseToken: string | null;
  refreshToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user: clerkUser, isLoaded } = useUser();
  const { signOut: clerkSignOut, getToken } = useClerkAuth();
  const [user, setUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [supabaseToken, setSupabaseToken] = useState<string | null>(null);

  const refreshToken = useCallback(async (): Promise<string | null> => {
    if (!clerkUser) {
      console.log('No user available for token refresh');
      return null;
    }
    
    try {
      console.log('Refreshing Clerk session token...');
      const token = await getToken();
      console.log('Token refreshed successfully:', !!token);
      
      if (token) {
        setSupabaseToken(token);
        return token;
      } else {
        console.error('No token returned from getToken');
      }
    } catch (error) {
      console.error('Failed to refresh token:', error);
      // Clear the expired token
      setSupabaseToken(null);
    }
    
    return null;
  }, [clerkUser, getToken]);

  // Check if token is expired (basic JWT parsing)
  const isTokenExpired = useCallback((token: string): boolean => {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const currentTime = Math.floor(Date.now() / 1000);
      return payload.exp < currentTime;
    } catch (error) {
      console.error('Error parsing token:', error);
      return true; // Consider invalid tokens as expired
    }
  }, []);

  // Get a valid token, refreshing if necessary
  const getValidToken = useCallback(async (): Promise<string | null> => {
    if (!supabaseToken || isTokenExpired(supabaseToken)) {
      console.log('Token is expired or missing, refreshing...');
      return await refreshToken();
    }
    return supabaseToken;
  }, [supabaseToken, isTokenExpired, refreshToken]);

  useEffect(() => {
    if (!isLoaded) return;

    if (clerkUser) {
      setUser({
        id: clerkUser.id,
        email: clerkUser.primaryEmailAddress?.emailAddress,
        user_metadata: {
          full_name: clerkUser.fullName,
          avatar_url: clerkUser.imageUrl,
        },
      });
    } else {
      setUser(null);
      setSupabaseToken(null);
    }

    setLoading(false);
  }, [clerkUser, isLoaded]);

  // Set up automatic token refresh every 45 minutes
  useEffect(() => {
    if (!clerkUser) return;

    const interval = setInterval(() => {
      console.log('Automatic token refresh triggered');
      refreshToken();
    }, 45 * 60 * 1000); // 45 minutes

    return () => clearInterval(interval);
  }, [clerkUser, refreshToken]);

  const signOut = async () => {
    console.log('Signing out...');
    await clerkSignOut();
    setUser(null);
    setSupabaseToken(null);
    console.log('Sign out completed');
  };

  const value = {
    user,
    loading,
    signOut,
    supabaseToken,
    refreshToken: getValidToken // Export the improved token getter
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
