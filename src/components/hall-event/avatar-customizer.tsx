import type { HallAvatarConfig } from '../../lib/hall-event/model';

// The illustrated editor owns its DOM inside the court shadow root.
export function addGenderPicker(
  container: HTMLElement,
  selected: HallAvatarConfig['gender'],
  choose: (gender: HallAvatarConfig['gender']) => void,
) {
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Gênero');
  for (const gender of ['masculino', 'feminino'] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = gender === 'masculino' ? 'Masculino' : 'Feminino';
    button.classList.toggle('active', selected === gender);
    button.setAttribute('aria-pressed', String(selected === gender));
    button.onclick = () => choose(gender);
    container.append(button);
  }
}
