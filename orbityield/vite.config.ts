import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const apiPort=process.env.API_PORT||'3001';
export default defineConfig({root:'client',plugins:[react()],server:{host:'127.0.0.1',proxy:{'/api':`http://127.0.0.1:${apiPort}`}},build:{outDir:'../dist',emptyOutDir:true}});
