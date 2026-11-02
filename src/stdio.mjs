#!/usr/bin/env node
import {StdioServerTransport} from '@modelcontextprotocol/server/stdio';
import {createServer} from './server.mjs';
const server=createServer();
await server.connect(new StdioServerTransport(process.stdin,process.stdout,{maxBufferSize:256*1024}));
