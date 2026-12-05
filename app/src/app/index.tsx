// Sends a signed-in user to their role's home, otherwise to sign-up.
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';

import { getUser, homeFor, type User } from '@/lib/storage';

export default function Index() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    getUser().then(setUser);
  }, []);
  if (user === undefined) return null;
  return <Redirect href={user ? homeFor(user.role) : '/sign-up'} />;
}
