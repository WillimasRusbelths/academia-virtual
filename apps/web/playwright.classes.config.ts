import { defineConfig,devices } from '@playwright/test';
import identity from './playwright.identity.config';

export default defineConfig(identity,{
  testMatch:['classes-management.spec.ts','classes-student.spec.ts','classes-video.spec.ts','classes-chat-ui.spec.ts','classes-chat.spec.ts','classes-transport.spec.ts','classes-moderation-controls.spec.ts','classes-moderation.spec.ts'],
  timeout:180000,
  use:{baseURL:'http://localhost:5173',trace:'off',screenshot:'off',video:'off'},
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome'],viewport:{width:1280,height:900}}},
    {name:'mobile',use:{...devices['Pixel 7'],viewport:{width:360,height:800}}},
  ],
});
