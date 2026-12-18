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
