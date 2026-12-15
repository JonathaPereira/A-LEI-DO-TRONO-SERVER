'use client';
import { ApplicationShell } from './application/shell';
import { GameSurface } from './application/game-surface';
import { AdvancedResources } from './application/resources';
import { ApplicationRuntime } from '../app/application-runtime';
import { AttachmentImageViewer } from './files/image-viewer';
import { DesktopTitlebar } from './desktop/titlebar';

export function Application() {
  return (
    <>
      <DesktopTitlebar />
      <ApplicationShell>
        {(active, screen) => <GameSurface active={active} screen={screen} />}
      </ApplicationShell>
      <AttachmentImageViewer />
      <AdvancedResources />
      <ApplicationRuntime />
    </>
  );
}
