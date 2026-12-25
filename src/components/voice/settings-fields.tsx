'use client';
import { useEffect, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { VoiceSettings, VoiceSettingsSnapshot } from '../../lib/voice/settings';
import { isValidPttKey, mouseButtonToPttKey } from '../../lib/voice/push-to-talk';
import { AppIcon as Icon } from '../application/icons';
import { SCREEN_FORMATS, SCREEN_BITRATES } from '../../lib/voice/quality-policy';

const screenFormats = Object.entries(SCREEN_FORMATS).sort(
  ([, a], [, b]) => a.height - b.height || a.fps - b.fps,
);

const useSettings = (client: VoiceSettings) =>
  useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
function DeviceSelect({
  id,
  label,
  fallback,
  value,
  rows,
  disabled,
  className,
  title,
  select,
}: {
  id: string;
  label: string;
  fallback: string;
  value: string;
  rows: VoiceSettingsSnapshot['devices']['input'];
  disabled?: boolean;
  className?: string;
  title?: string;
  select(value: string): Promise<void>;
}) {
  return (
    <label className={className}>
      <span>{label}</span>
      <select
        id={id}
        value={value}
        disabled={disabled}
        title={title}
        onChange={(event) => {
          void select(event.target.value);
        }}
      >
        <option value="">{fallback}</option>
        {rows.map((row) => (
          <option key={row.id} value={row.id}>
            {row.label}
          </option>
        ))}
        {value && !rows.some((row) => row.id === value) && (
          <option value={value}>Dispositivo selecionado</option>
        )}
      </select>
    </label>
  );
}
function Gain({
  id,
  label,
  value,
  set,
}: {
  id: 'mic' | 'output';
  label: string;
  value: number;
  set(value: string): Promise<void>;
}) {
  return (
    <label className="mn-gain-label">
      <span>{label}</span>
      <output id={id + 'GainValue'}>{value}%</output>
      <input
        id={id + 'GainSlider'}
        type="range"
        min={0}
        max={300}
        step={5}
        value={value}
        onInput={(event) => {
          void set(event.currentTarget.value);
        }}
        onChange={(event) => {
          void set(event.target.value);
        }}
      />
    </label>
  );
}
function noisePresentation(state: VoiceSettingsSnapshot) {
  const { mode } = state.noise;
  const labels = {
    off: ['Desligado', 'Supressão desligada. O controle de volume continua ativo.'],
    idle: [
      'Preparado',
      state.controls.voiceLightMode || state.controls.noiseEngine === 'native'
        ? 'A redução nativa será solicitada ao entrar na voz.'
        : 'O RNNoise será ativado no seu microfone ao entrar na voz.',
    ],
    loading: ['Iniciando…', 'Carregando o processamento do microfone…'],
    rnnoise: [
      'RNNoise',
      'RNNoise ativo no seu microfone. Processamento local, antes de enviar a voz.',
    ],
    native: ['Navegador', 'Redução nativa ativa no microfone.'],
    paused: ['Pausado', 'Processamento pausado. Use Liberar áudio para retomá-lo.'],
    unavailable: [
      'Indisponível',
      'Não foi possível ativar a supressão. O microfone continua transmitindo.',
    ],
  };
  return labels[mode];
}
export function VoiceAudioSettings({
  client,
  desktop,
  children,
}: {
  client: VoiceSettings;
  desktop: boolean;
  children: ReactNode;
}) {
  const state = useSettings(client),
    controls = state.controls,
    ptt = state.pushToTalk,
    [noise, detail] = noisePresentation(state);

  useEffect(() => {
    if (!ptt.recording) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') {
        client.setPttRecording(false);
        return;
      }
      if (isValidPttKey(event.code)) {
        void client.setPttKey(event.code);
        client.setPttRecording(false);
      }
    };
    const onMouseDown = (event: MouseEvent) => {
      const code = mouseButtonToPttKey(event.button);
      if (!code) return;
      event.preventDefault();
      event.stopPropagation();
      void client.setPttKey(code);
      client.setPttRecording(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousedown', onMouseDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onMouseDown, true);
      client.setPttRecording(false);
    };
  }, [ptt.recording, client]);

  return (
    <>
      <div className="settings-section-heading">
        <div>
          <small>ENTRADA &amp; SAÍDA</small>
          <strong>Áudio da chamada</strong>
        </div>
        <span>Dispositivos e processamento</span>
      </div>
      <div className="voice-devices voice-devices-vertical">
        <DeviceSelect
          id="voiceInputSelect"
          label="Microfone"
          fallback="Microfone padrão"
          value={controls.selectedInput}
          rows={state.devices.input}
          select={client.selectInput}
        />
        <DeviceSelect
          id="voiceOutputSelect"
          title={
            !state.outputSupported
              ? 'Este navegador não permite escolher a saída de áudio pelo site.'
              : undefined
          }
          label="Saída de áudio"
          fallback="Saída padrão"
          value={state.output}
          rows={state.devices.output}
          disabled={!state.outputSupported}
          select={client.setOutput}
        />
      </div>
      <div className="mn-gain-controls" aria-label="Controles de ganho de áudio">
        <Gain
          id="mic"
          label="Meu microfone"
          value={controls.microphoneVolume}
          set={client.setMicrophoneGain}
        />
        <Gain
          id="output"
          label="Áudio de saída"
          value={state.outputVolume}
          set={client.setOutputGain}
        />
        <p>
          Volumes individuais de outros usuários aparecem nos participantes quando você entra na
          chamada.
        </p>
      </div>
      <div className="mn-mic-test" aria-label="Teste de microfone ao vivo">
        <div className="mn-mic-test-row">
          <button
            id="micTestBtn"
            type="button"
            className={
              'royal-btn settings-secondary' + (state.micTest.active ? ' danger-active' : '')
            }
            disabled={state.micTest.loading || state.microphoneLoading}
            aria-pressed={state.micTest.active}
            aria-describedby="micTestHelp"
            onClick={() => {
              void client.toggleMicTest();
            }}
          >
            {state.micTest.loading
              ? 'Iniciando teste…'
              : state.micTest.active
                ? 'Parar teste'
                : 'Testar microfone'}
          </button>
          <div
            id="micTestMeter"
            className={'mn-mic-vu' + (state.micTest.active ? ' active' : '')}
            role="meter"
            aria-label="Nível do microfone"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.micTest.level}
          >
            <div
              className="mn-mic-vu-fill"
              style={{ width: `${state.micTest.active ? state.micTest.level : 0}%` }}
            />
          </div>
        </div>
        <small id="micTestHelp" className="noise-suppression-status">
          Enquanto você testa, seu microfone fica mutado para a chamada.
        </small>
        {state.micTest.error && (
          <small className="noise-suppression-status mn-mic-test-error" role="alert">
            {state.micTest.error}
          </small>
        )}
      </div>
      <div className="mn-ptt-controls" aria-label="Modo de entrada do microfone">
        <label>
          <span>Modo de entrada</span>
          <select
            id="voiceInputModeSelect"
            value={ptt.mode}
            onChange={(event) => {
              void client.setVoiceInputMode(event.target.value);
            }}
          >
            <option value="vad">Detecção de voz (padrão)</option>
            <option value="ptt">Push-to-Talk (Aperte para falar)</option>
          </select>
        </label>
        {ptt.mode === 'ptt' && (
          <div className="mn-ptt-options">
            <div className="mn-ptt-key-row">
              <span>Tecla do Push-to-Talk</span>
              <button
                id="pttKeyRecordBtn"
                type="button"
                className={
                  'royal-btn settings-secondary' +
                  (ptt.recording ? ' ptt-recording' : ptt.active ? ' noise-active' : '')
                }
                aria-pressed={ptt.recording}
                onClick={() => client.setPttRecording(!ptt.recording)}
              >
                {ptt.recording
                  ? 'Pressione uma tecla ou botão lateral… (Esc cancela)'
                  : `Definir tecla: ${ptt.keyLabel}`}
              </button>
            </div>
            <label className="mn-gain-label">
              <span>Atraso ao soltar</span>
              <output id="pttReleaseDelayValue">{ptt.releaseDelayMs} ms</output>
              <input
                id="pttReleaseDelaySlider"
                type="range"
                min={0}
                max={500}
                step={25}
                value={Math.min(500, ptt.releaseDelayMs)}
                onInput={(event) => {
                  void client.setPttReleaseDelay(event.currentTarget.value);
                }}
                onChange={(event) => {
                  void client.setPttReleaseDelay(event.target.value);
                }}
              />
            </label>
            <small id="pttModeHelp" className="noise-suppression-status">
              No modo Push-to-Talk o microfone fica fechado em repouso e abre apenas enquanto você
              segura <strong>{ptt.keyLabel}</strong> (respeitando silenciamento manual,
              ensurdecimento e campos de texto).{' '}
              {desktop && ptt.globalSupported
                ? 'No app Windows, a tecla funciona também com jogos em tela cheia (exceto jogos executados como Administrador se o M&N não estiver elevado).'
                : 'No navegador, o atalho funciona enquanto a aba estiver em foco e fecha automaticamente ao alternar de janela.'}
            </small>
          </div>
        )}
      </div>
      <button
        id="noiseSuppressionBtn"
        hidden={desktop}
        type="button"
        className={
          'royal-btn settings-secondary ' +
          (controls.noiseSuppression ? 'noise-active' : 'danger-active')
        }
        disabled={state.microphoneLoading}
        aria-pressed={controls.noiseSuppression}
        title={detail}
        data-engine={state.noise.mode}
        onClick={() => {
          void client.toggleSuppression();
        }}
      >
        Supressor: {noise}
      </button>
      <label id="noiseModeLabel" className="desktop-noise-mode" hidden={!desktop}>
        Redução de ruído
        <select
          id="noiseModeSelect"
          value={controls.noiseSuppression ? controls.noiseEngine : 'off'}
          disabled={state.microphoneLoading}
          onChange={(event) => {
            void client.setNoiseMode(event.target.value);
          }}
        >
          <option value="native">Nativa · padrão</option>
          <option value="rnnoise">RNNoise · redução mais forte</option>
          <option value="off">Desligada</option>
        </select>
      </label>
      <small
        id="noiseSuppressionStatus"
        className="noise-suppression-status"
        role="status"
        aria-live="polite"
      >
        {detail}
      </small>
      {controls.noiseSuppression &&
        !controls.voiceLightMode &&
        (!desktop || controls.noiseEngine === 'rnnoise') && (
          <div className="mn-ptt-controls" aria-label="Sensibilidade de voz do RNNoise">
            <label>
              <span>Sensibilidade de voz (foco na voz próxima)</span>
              <select
                id="voiceGateModeSelect"
                value={controls.voiceGateAuto ? 'auto' : 'manual'}
                disabled={state.microphoneLoading}
                onChange={(event) => {
                  void client.setVoiceGateAuto(event.target.value === 'auto');
                }}
              >
                <option value="auto">Automática · bloqueia vozes ao fundo (padrão)</option>
                <option value="manual">Manual · ajuste fino</option>
              </select>
            </label>
            {!controls.voiceGateAuto && (
              <div className="mn-ptt-options">
                <label className="mn-gain-label">
                  <span>Filtro de voz de fundo</span>
                  <output id="voiceGateSensitivityValue">{controls.voiceGateSensitivity}%</output>
                  <input
                    id="voiceGateSensitivitySlider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={controls.voiceGateSensitivity}
                    onInput={(event) => {
                      void client.setVoiceGateSensitivity(event.currentTarget.value);
                    }}
                    onChange={(event) => {
                      void client.setVoiceGateSensitivity(event.target.value);
                    }}
                  />
                </label>
              </div>
            )}
            <small id="voiceGateHelp" className="noise-suppression-status">
              {controls.voiceGateAuto
                ? 'Adapta-se ao volume da sua voz próxima ao microfone para bloquear conversas distantes e preservar seu timbre natural.'
                : 'Aumente a porcentagem para bloquear conversas e sons ao fundo (exige falar mais perto); diminua para captar fala baixa.'}
            </small>
          </div>
        )}
      <button
        id="voiceLightModeBtn"
        className={
          'royal-btn settings-secondary' + (controls.voiceLightMode ? ' noise-active' : '')
        }
        type="button"
        disabled={state.microphoneLoading}
        aria-pressed={controls.voiceLightMode}
        aria-describedby="voiceLightModeHelp"
        onClick={() => {
          void client.toggleLightMode();
        }}
      >
        Modo leve para jogar: {controls.voiceLightMode ? 'Ligado' : 'Desligado'}
      </button>
      <small id="voiceLightModeHelp" className="noise-suppression-status">
        Usa a redução nativa e reduz animações e medições. Pode ajudar em jogos pesados; não reserva
        recursos nem garante áudio sem cortes. Vale apenas neste aparelho.
      </small>
      {children}
    </>
  );
}
function QualityHint({ state }: { state: VoiceSettingsSnapshot }) {
  const { profile, effectiveQuality, preferences } = state.quality;
  return (
    <small id="qualityHint" className="quality-hint">
      {profile.screen.height}p / {profile.screen.fps} FPS · Bitrate máximo:{' '}
      {profile.screenBitrate / 1000000} Mbps.
      {effectiveQuality !== preferences.transmissionQuality
        ? ' • Freio de uso ativo: qualidade reduzida automaticamente.'
        : ''}{' '}
      A taxa real depende da rede e do conteúdo.
    </small>
  );
}
export function VoiceCaptureSettings({
  client,
  desktop,
}: {
  client: VoiceSettings;
  desktop: boolean;
}) {
  const state = useSettings(client),
    preferences = state.quality.preferences;
  return (
    <>
      {desktop && (
        <>
          <h2>Captura de tela</h2>
          <p className="appearance-help">
            Qualidade e áudio da transmissão. Você escolhe a tela ou janela ao compartilhar, e pode
            trocar sem interromper a anterior.
          </p>
        </>
      )}
      <div className="voice-devices voice-devices-vertical">
        <label>
          <span>Qualidade da stream</span>
          <select
            id="screenFormatSelect"
            value={preferences.screenFormat}
            onChange={(event) => {
              void client.selectFormat(event.target.value);
            }}
          >
            {screenFormats.map(([id, format]) => (
              <option key={id} value={id}>
                {format.height}p / {format.fps} FPS
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Bitrate da tela</span>
          <select
            id="screenBitrateSelect"
            value={preferences.screenBitrateMbps}
            onChange={(event) => {
              void client.selectBitrate(event.target.value);
            }}
          >
            {SCREEN_BITRATES.map((value) => (
              <option key={value} value={value} disabled={state.highLimited && value > 6}>
                {value} Mbps{value === 8 ? ' • recomendado' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Conteúdo compartilhado</span>
          <select
            id="screenContentSelect"
            value={preferences.screenContent}
            onChange={(event) => {
              void client.selectContent(event.target.value);
            }}
          >
            <option value="motion">Fluidez • jogos, transmissões e movimento contínuo</option>
            <option value="detail">Nitidez • textos, slides e documentos estáticos</option>
          </select>
        </label>
        <label>
          <span>Codec da tela</span>
          <select
            id="screenCodecSelect"
            value={preferences.screenCodec}
            onChange={(event) => {
              void client.selectCodec(event.target.value);
            }}
          >
            <option value="auto">
              Automático • GPU / Hardware (recomendado para 1080p 60 FPS)
            </option>
            <option value="native-h264">
              Nativo GPU • NVENC / AMF / QSV (zero-copy Windows beta)
            </option>
            <option value="h264">H.264 High • hardware (NVENC / AMF / QSV)</option>
            <option value="av1">AV1 • hardware moderno (RTX 40+, RX 7000+, Arc)</option>
            <option value="vp9">VP9 • nitidez para textos e telas estáticas</option>
            <option value="vp8">VP8 • compatibilidade legada</option>
          </select>
        </label>
      </div>
      <label className="mn-share-audio">
        <input
          id="shareStreamAudio"
          type="checkbox"
          checked={state.shareAudio}
          onChange={(event) => client.setShareAudio(event.target.checked)}
        />
        <span>Compartilhar áudio da stream</span>
      </label>
      <small className="settings-context-help">
        {desktop
          ? 'Para áudio isolado, escolha o aplicativo/jogo no seletor. O áudio do computador inteiro pode incluir as vozes da chamada.'
          : 'No seletor do navegador, marque Compartilhar áudio. Para enviar o som de um vídeo, prefira compartilhar a aba que o reproduz. Esta opção vale para a próxima transmissão.'}
      </small>
      {desktop && <QualityHint state={state} />}
    </>
  );
}
export function VoiceVideoSettings({
  client,
  desktop,
}: {
  client: VoiceSettings;
  desktop: boolean;
}) {
  const state = useSettings(client);
  return (
    <>
      <div className="settings-section-heading">
        <div>
          <small>{desktop ? 'VÍDEO DA CHAMADA' : 'CÂMERA & TRANSMISSÃO'}</small>
          <strong>{desktop ? 'Câmera' : 'Vídeo'}</strong>
        </div>
        <span>Qualidade adaptativa</span>
      </div>
      <div className="voice-devices voice-devices-vertical">
        <DeviceSelect
          id="cameraInputSelect"
          className="camera-device-label"
          label="Câmera"
          fallback="Câmera padrão"
          value={state.controls.selectedCamera}
          rows={state.devices.camera}
          disabled={state.controls.cameraTogglePending || state.cameraLoading}
          select={client.selectCamera}
        />
        <label className="quality-device-label">
          <span>Perfil de câmera e áudio</span>
          <select
            id="transmissionQualitySelect"
            value={state.quality.preferences.transmissionQuality}
            onChange={(event) => {
              void client.selectQuality(event.target.value);
            }}
          >
            <option value="economy">Economia • 720p / 30 FPS</option>
            <option value="balanced">Equilibrada • 720p / 30 FPS</option>
            <option value="high" disabled={state.highLimited}>
              Alta • 720p / 30 FPS
            </option>
          </select>
        </label>
      </div>
      {!desktop && <VoiceCaptureSettings client={client} desktop={false} />}
      <div className="settings-action-grid">
        <button
          id="refreshDevicesBtn"
          className="small-btn settings-secondary"
          onClick={() => {
            void client.enumerate();
          }}
        >
          <Icon name="swap" size={15} /> Atualizar dispositivos
        </button>
      </div>
      {!desktop && <QualityHint state={state} />}
    </>
  );
}
