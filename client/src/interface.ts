import { itemLabels, tuning, type Gear } from '../../shared/src/combat'

export function bindMenuTools(overlay: HTMLElement) {
  const tools = Array.from(overlay.querySelectorAll<HTMLDetailsElement>('details'))
  for (const tool of tools) {
    const close = () => {
      tool.open = false
      tool.querySelector('summary')!.focus()
    }
    tool.querySelector('button.close')!.addEventListener('click', close)
    tool.addEventListener('keydown', event => {
      if (event.key === 'Escape') close()
    })
    tool.addEventListener('focusout', event => {
      if (event.relatedTarget instanceof Node && !tool.contains(event.relatedTarget)) tool.open = false
    })
    overlay.addEventListener('click', event => {
      if (event.target instanceof Node && !tool.contains(event.target)) tool.open = false
    })
  }
  return () => { for (const tool of tools) tool.open = false }
}

export function mountGear(status: HTMLElement) {
  const item = document.createElement('span')
  const ammo = document.createElement('strong')
  const health = document.createElement('span')
  const armor = document.createElement('span')
  const reload = document.createElement('span')
  const separator = () => {
    const dot = document.createElement('span')
    dot.textContent = ' · '
    dot.hidden = true
    return dot
  }
  health.className = 'health'
  armor.className = 'armor'
  reload.className = 'reload'
  status.append(item, separator(), ammo, separator(), health, separator(), armor, reload)

  return (gear: Gear) => {
    const active = gear.active
    const rounds = gear.rounds[active]
    const quantity = tuning[active].capacity ? rounds + ' / ' + gear.reserve[active]
      : active === 'healing' ? gear.kits + ' PATCHES' : 'MELEE'
    if (item.textContent !== itemLabels[active]) {
      item.textContent = itemLabels[active]
      status.dataset.active = active
    }
    if (ammo.textContent !== quantity) {
      ammo.textContent = quantity
      status.dataset.ammo = String(rounds)
    }
    if (health.textContent !== 'HP ' + gear.health) {
      health.textContent = 'HP ' + gear.health
      health.style.setProperty('--value', gear.health + '%')
      health.classList.toggle('critical', gear.health <= 25)
    }
    if (armor.textContent !== 'ARMOR ' + gear.shield) {
      armor.textContent = 'ARMOR ' + gear.shield
      armor.style.setProperty('--value', gear.shield + '%')
    }
    const state = gear.reloadTicks ? ' · RELOADING' : ''
    if (reload.textContent !== state) reload.textContent = state
  }
}
