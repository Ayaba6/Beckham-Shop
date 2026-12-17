import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../config/supabaseClient';
import { displayLoginId, loginIdOf } from '../utils/loginId';

const AuthContext = createContext();

export const ROLE_LABELS = {
  admin: 'Administrateur',
  cashier: 'Caissière',
  seller: 'Vendeur',
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profilesMissing, setProfilesMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Compte supprimé par l'administrateur : on ferme la session ouverte sur cet appareil
  // (« local » : le serveur refuse déjà ce compte, inutile de le prévenir)
  const kickOut = useCallback(async () => {
    setProfile(null);
    await supabase.auth.signOut({ scope: 'local' });
    alert("Ce compte a été supprimé. Contactez l'administrateur.");
  }, []);

  // Charger le profil (nom, rôle) de l'utilisateur connecté
  const loadProfile = useCallback(async (user) => {
    if (!user) {
      setProfile(null);
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      // Table absente (supabase/profiles.sql pas encore exécuté) : on garde l'accès complet
      const missing = error.code === '42P01' || error.code === 'PGRST205';
      setProfilesMissing(missing);
      if (!missing) console.error('Erreur chargement profil:', error.message);
      setProfile(null);
      return;
    }
    setProfilesMissing(false);
    if (data?.disabled) return kickOut();
    setProfile(data);
  }, [kickOut]);

  // Sur tous les appareils encore connectés : on revérifie le compte toutes les 30 s
  // et dès que l'application revient au premier plan
  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return undefined;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const { data } = await supabase.from('profiles').select('disabled').eq('id', userId).maybeSingle();
      if (data?.disabled) kickOut();
    };
    const timer = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [userId, kickOut]);

  useEffect(() => {
    // Récupérer la session existante (stockée par Supabase dans le navigateur)
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session?.user ?? null);
      setLoading(false);
    });

    // Suivre les connexions / déconnexions
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      // Différé pour ne pas appeler Supabase à l'intérieur du callback d'authentification
      setTimeout(() => loadProfile(newSession?.user ?? null), 0);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  // Connexion par téléphone (ou email) et mot de passe
  const signIn = async (identifier, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: loginIdOf(identifier), password });
    if (error) {
      console.error('Erreur de connexion:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  };

  // Déconnexion
  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) console.error('Erreur de déconnexion:', error.message);
  };

  const user = session?.user ?? null;
  const role = profilesMissing ? 'admin' : profile?.role || 'seller';

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        role,
        isAdmin: role === 'admin',
        // Le vendeur réceptionne le stock et consulte les produits ; il n'encaisse pas
        isSeller: role === 'seller',
        profilesMissing,
        displayName: profile?.full_name || displayLoginId(user?.email) || 'Utilisateur',
        loading,
        signIn,
        signOut,
        refreshProfile: () => loadProfile(user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
