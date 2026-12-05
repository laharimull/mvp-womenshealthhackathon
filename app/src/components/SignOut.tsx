import { router } from 'expo-router';

import { Button } from '@/components/ui';
import { signOut } from '@/lib/storage';

export function SignOut() {
  return (
    <Button label="Sign out" variant="secondary" testID="sign-out"
      onPress={async () => {
        await signOut();
        router.replace('/sign-up');
      }} />
  );
}
