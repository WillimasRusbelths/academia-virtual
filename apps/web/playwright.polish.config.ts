import { defineConfig } from '@playwright/test';
import base from './playwright.identity.config';
export default defineConfig(base,{
  testMatch:'polish-*.spec.ts',
  timeout:180000,
  retries:0,
  workers:1,
  projects:[
    {name:'360',use:{viewport:{width:360,height:800}}},
    {name:'768',use:{viewport:{width:768,height:1024}}},
    {name:'1280',use:{viewport:{width:1280,height:960}}},
  ],
  use:{trace:'off',screenshot:'off',video:'off'},
});
