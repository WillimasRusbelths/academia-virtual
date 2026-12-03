import { test,expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { keyboardTo } from '../support/accessibility';

async function fixture(page:Page,painted=true){
  await page.setContent(`<style>
    main {margin:100px 0 0 20px;}
    a:focus-visible {outline:${painted?'3px solid blue':'none'};box-shadow:none;}
  </style><main><button>Anterior</button><a href="#inicio">Inicio</a><button>Siguiente</button></main>`);
  return page.getByRole('link',{name:'Inicio',exact:true});
}

test('el ayudante vuelve a entrar con teclado si el enlace ya tenia foco de puntero',async({page})=>{
  const target=await fixture(page);
  // Solo prepara el estado que causaba el falso negativo, no navega el producto.
  await target.click();
  expect(await target.evaluate(element=>element===document.activeElement)).toBe(true);
  expect(await target.evaluate(element=>element.matches(':focus-visible'))).toBe(false);
  await keyboardTo(page,target);
  await expect(target).toBeFocused();
  expect(await target.evaluate(element=>element.matches(':focus-visible'))).toBe(true);
});

test('el ayudante conserva un foco de teclado que ya es visible',async({page})=>{
  const target=await fixture(page);
  await page.keyboard.press('Tab');await page.keyboard.press('Tab');
  await expect(target).toBeFocused();
  await page.evaluate(()=>{document.addEventListener('keydown',()=>document.body.dataset.unexpectedKey='true');});
  await keyboardTo(page,target);
  expect(await page.locator('body').getAttribute('data-unexpected-key')).toBeNull();
});

test('sigue rechazando un control sin indicador pintado tras recibir Tab',async({page})=>{
  const target=await fixture(page,false);
  await target.click();
  await expect(keyboardTo(page,target)).rejects.toThrow('US3_PENDING_FOCUS');
  expect(await target.evaluate(element=>element.matches(':focus-visible'))).toBe(true);
});
