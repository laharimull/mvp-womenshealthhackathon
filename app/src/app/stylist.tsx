import { SignOut } from '@/components/SignOut';
import { Body, Screen, Title } from '@/components/ui';

export default function StylistHome() {
  return (
    <Screen footer={<SignOut />}>
      <Title>Coming soon</Title>
      <Body>Coming soon: salon observation and consented care connection.</Body>
    </Screen>
  );
}
