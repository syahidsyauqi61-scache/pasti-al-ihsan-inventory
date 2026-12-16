
import React, {
  createContext,
  useContext,
  useEffect,
  useState
} from 'react';

import { supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const fetchUserProfile = async (userId) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;

      if (!data.is_active) {
        await supabase.auth.signOut({ scope: 'local' });
        setUser(null);
        setProfile(null);
        setAuthError(
          'Akaun anda telah dinyahaktifkan. Sila hubungi pihak pentadbir PASTI.'
        );
        return null;
      }

      setProfile(data);
      setAuthError(null);

      return data;
    } catch (err) {
      console.error('RALAT PROFIL SEBENAR:', err);
      setAuthError(`Gagal memuatkan profil: ${err.message}`);
      return null;
    }
  };

  useEffect(() => {
    let mounted = true;
    let initializing = true;

    const initializeAuth = async () => {
      try {
        const { data: { session }, error } =
          await supabase.auth.getSession();

        if (error) throw error;

        // Logout sesi lama apabila aplikasi dibuka atau refresh
        if (session?.user) {
          await supabase.auth.signOut({ scope: 'local' });
        }

        if (mounted) {
          setUser(null);
          setProfile(null);
        }
      } catch (err) {
        console.error('Ralat inisialisasi sesi:', err);
      } finally {
        initializing = false;

        if (mounted) {
          setLoading(false);
        }
      }
    };

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted || initializing) return;

      if (event === 'SIGNED_OUT' || !session?.user) {
        setUser(null);
        setProfile(null);
      } else {
        setUser(session.user);
        setProfile(null);
      }

      setLoading(false);
    });

    initializeAuth();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email, password) => {
    setAuthError(null);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) {
      throw new Error(
        error.message === 'Invalid login credentials'
          ? 'E-mel atau kata laluan tidak tepat. Sila cuba lagi.'
          : error.message
      );
    }

    if (data?.user) {
      const userProfile = await fetchUserProfile(data.user.id);

      if (!userProfile) {
        await supabase.auth.signOut({ scope: 'local' });
        throw new Error(
          'Profil pengguna tidak sah atau tidak aktif.'
        );
      }
    }

    return data;
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) throw error;

    setUser(null);
    setProfile(null);
  };

  const value = {
    user,
    profile,
    role: profile?.role || null,
    isAdmin: profile?.role === 'ADMIN',
    isTeacher: profile?.role === 'GURU',
    loading,
    authError,
    signIn,
    signOut
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth mesti digunakan di dalam AuthProvider'
    );
  }

  return context;
};
