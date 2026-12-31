'use client';
import { useModel, type ApplicationServices } from '../application/services';
import { CourtView } from './court-view';

type HallProps = {
  runtime: ApplicationServices;
  catalog: React.ReactNode;
  onSelectHall(): void;
  onSwitchClassic(): void;
};

export function HallEventView(props: HallProps) {
  const auth = useModel(props.runtime.TronoAuth);
  const account = auth.user || auth.guest;
  if (!account) return null;
  return <CourtView key={account.id} {...props} accountId={account.id} name={account.nickname} />;
}
