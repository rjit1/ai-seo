const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const crypto = require('crypto');

// Map of Anthropic models to Kiro/CodeWhisperer models
const ModelMap = {
    "claude-sonnet-4-20250514": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-sonnet-4-6": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-sonnet-4-5": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-sonnet-4": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-opus-4-8": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-opus-4-7": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-opus-4-6": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-opus-4-5": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-haiku-4-5": "CLAUDE_3_7_SONNET_20250219_V1_0",
    "claude-3-5-haiku-20241022": "CLAUDE_3_7_SONNET_20250219_V1_0",
    "claude-3-5-sonnet-20241022": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-3-5-sonnet-20240620": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-3-5-sonnet": "CLAUDE_SONNET_4_20250514_V1_0",
    "claude-3-5-haiku": "CLAUDE_3_7_SONNET_20250219_V1_0",
    "claude-3-haiku-20240307": "CLAUDE_3_7_SONNET_20250219_V1_0",
    "claude-3-haiku": "CLAUDE_3_7_SONNET_20250219_V1_0",
    "claude-3-opus-20240229": "CLAUDE_SONNET_4_20250514_V1_0"
};

function getModelId(anthropicModel) {
    if (!anthropicModel) return "CLAUDE_SONNET_4_20250514_V1_0";
    
    // Normalize model ID by removing [1m] context suffix
    let model = anthropicModel.replace(/\[\d+m\]$/, '');
    
    if (ModelMap[model]) {
        return ModelMap[model];
    }
    if (ModelMap[anthropicModel]) {
        return ModelMap[anthropicModel];
    }
    
    // Generic fallback checks based on model names
    if (model.includes('haiku')) {
        return "CLAUDE_3_7_SONNET_20250219_V1_0";
    }
    if (model.includes('opus') || model.includes('sonnet')) {
        return "CLAUDE_SONNET_4_20250514_V1_0";
    }
    
    // Default fallback
    return "CLAUDE_SONNET_4_20250514_V1_0";
}

function getTokenFilePath() {
    const homeDir = os.homedir();
    return path.join(homeDir, '.aws', 'sso', 'cache', 'kiro-auth-token.json');
}

function readToken() {
    const filePath = getTokenFilePath();
    if (!fs.existsSync(filePath)) {
        console.error("Token file not found at " + filePath + ". Please install Kiro and log in first.");
        process.exit(1);
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function refreshToken() {
    const tokenPath = getTokenFilePath();
    const currentToken = readToken();
    
    console.log("Refreshing Kiro token...");
    try {
        const resp = await fetch("https://prod.us-east-1.auth.desktop.kiro.dev/refreshToken", {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken: currentToken.refreshToken })
        });
        
        if (!resp.ok) {
            const body = await resp.text();
            throw new Error(`Status ${resp.status}: ${body}`);
        }
        
        const refreshResp = await resp.json();
        const newToken = {
            accessToken: refreshResp.accessToken,
            refreshToken: refreshResp.refreshToken,
            expiresAt: refreshResp.expiresAt || new Date(Date.now() + 3600 * 1000).toISOString(),
            profileArn: currentToken.profileArn,
            authMethod: currentToken.authMethod,
            provider: currentToken.provider
        };
        
        fs.writeFileSync(tokenPath, JSON.stringify(newToken, null, 2), 'utf8');
        console.log("Token refreshed successfully!");
        return newToken;
    } catch (err) {
        console.error("Error refreshing token:", err.message);
        process.exit(1);
    }
}

function exportEnvVars() {
    const token = readToken();
    if (process.platform === 'win32') {
        console.log("CMD:");
        console.log(`set ANTHROPIC_BASE_URL=http://localhost:8080`);
        console.log(`set ANTHROPIC_API_KEY=${token.accessToken}\n`);
        console.log("Powershell:");
        console.log(`$env:ANTHROPIC_BASE_URL="http://localhost:8080"`);
        console.log(`$env:ANTHROPIC_API_KEY="${token.accessToken}"`);
    } else {
        console.log(`export ANTHROPIC_BASE_URL=http://localhost:8080`);
        console.log(`export ANTHROPIC_API_KEY="${token.accessToken}"`);
    }
}

function setClaude() {
    const homeDir = os.homedir();
    const claudeJsonPath = path.join(homeDir, '.claude.json');
    if (!fs.existsSync(claudeJsonPath)) {
        console.error("Claude configuration file not found at " + claudeJsonPath + ". Confirm Claude Code is installed.");
        process.exit(1);
    }
    const data = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'));
    data.hasCompletedOnboarding = true;
    data.kiro2cc = true;
    fs.writeFileSync(claudeJsonPath, JSON.stringify(data, null, 2), 'utf8');
    console.log("Claude configuration file updated successfully.");
}

function getMessageContent(content) {
    if (typeof content === 'string') {
        return content || "answer for user question";
    }
    if (Array.isArray(content)) {
        let texts = [];
        for (const block of content) {
            if (block && typeof block === 'object') {
                if (block.type === 'text') {
                    texts.push(block.text || '');
                } else if (block.type === 'tool_result') {
                    if (typeof block.content === 'string') {
                        texts.push(block.content);
                    } else if (Array.isArray(block.content)) {
                        for (const b of block.content) {
                            if (b && typeof b === 'object' && b.type === 'text') {
                                texts.push(b.text || '');
                            }
                        }
                    }
                }
            }
        }
        return texts.join('\n') || "answer for user question";
    }
    return "answer for user question";
}

function buildCodeWhispererRequest(anthropicReq, token) {
    const modelId = getModelId(anthropicReq.model);
    const content = getMessageContent(anthropicReq.messages[anthropicReq.messages.length - 1].content);
    
    const cwReq = {
        profileArn: token.profileArn || "arn:aws:codewhisperer:us-east-1:699475941385:profile/EHGA3GRVQMUK",
        conversationState: {
            chatTriggerType: "MANUAL",
            conversationId: crypto.randomUUID(),
            currentMessage: {
                userInputMessage: {
                    content: content,
                    modelId: modelId,
                    origin: "AI_EDITOR",
                    userInputMessageContext: {}
                }
            },
            history: []
        }
    };
    
    // Tools
    if (anthropicReq.tools && anthropicReq.tools.length > 0) {
        cwReq.conversationState.currentMessage.userInputMessage.userInputMessageContext.tools = anthropicReq.tools.map(tool => ({
            toolSpecification: {
                name: tool.name,
                description: tool.description,
                inputSchema: {
                    json: tool.input_schema
                }
            }
        }));
    }
    
    // History
    const history = [];
    const assistantDefaultMsg = {
        assistantResponseMessage: {
            content: "I will follow these instructions",
            toolUses: []
        }
    };
    
    if (anthropicReq.system) {
        const sysText = getMessageContent(anthropicReq.system);
        history.push({
            userInputMessage: {
                content: sysText,
                modelId: modelId,
                origin: "AI_EDITOR"
            }
        });
        history.push(assistantDefaultMsg);
    }
    
    for (let i = 0; i < anthropicReq.messages.length - 1; i++) {
        const msg = anthropicReq.messages[i];
        if (msg.role === 'user') {
            history.push({
                userInputMessage: {
                    content: getMessageContent(msg.content),
                    modelId: modelId,
                    origin: "AI_EDITOR"
                }
            });
            if (i + 1 < anthropicReq.messages.length - 1 && anthropicReq.messages[i+1].role === 'assistant') {
                const nextMsg = anthropicReq.messages[i+1];
                history.push({
                    assistantResponseMessage: {
                        content: getMessageContent(nextMsg.content),
                        toolUses: []
                    }
                });
                i++;
            }
        }
    }
    
    cwReq.conversationState.history = history;
    return cwReq;
}

function parseFrames(buffer, onEvent) {
    let offset = 0;
    while (offset < buffer.length) {
        if (buffer.length - offset < 12) {
            return buffer.subarray(offset);
        }
        
        const totalLen = buffer.readUInt32BE(offset);
        const headerLen = buffer.readUInt32BE(offset + 4);
        console.log("totalLen:", totalLen, "headerLen:", headerLen, "offset:", offset, "buffer.length:", buffer.length);
        
        if (offset + totalLen > buffer.length) {
            return buffer.subarray(offset);
        }
        
        const payloadStart = offset + 12 + headerLen;
        const payloadLen = totalLen - headerLen - 16;
        
        const payload = buffer.subarray(payloadStart, payloadStart + payloadLen);
        const payloadStr = payload.toString('utf8').replace(/^vent/, '');
        
        try {
            const evt = JSON.parse(payloadStr);
            onEvent(evt);
        } catch (err) {
            console.error("JSON parse error:", err.message, "Payload was:", payloadStr);
        }
        
        offset += totalLen;
    }
    return Buffer.alloc(0);
}

function convertAssistantEventToSSE(evt) {
    if (evt.content) {
        return {
            event: "content_block_delta",
            data: {
                type: "content_block_delta",
                index: 0,
                delta: {
                    type: "text_delta",
                    text: evt.content
                }
            }
        };
    } else if (evt.toolUseId && evt.name && !evt.stop) {
        if (!evt.input) {
            return {
                event: "content_block_start",
                data: {
                    type: "content_block_start",
                    index: 1,
                    content_block: {
                        type: "tool_use",
                        id: evt.toolUseId,
                        name: evt.name,
                        input: {}
                    }
                }
            };
        } else {
            return {
                event: "content_block_delta",
                data: {
                    type: "content_block_delta",
                    index: 1,
                    delta: {
                        type: "input_json_delta",
                        id: evt.toolUseId,
                        name: evt.name,
                        partial_json: evt.input
                    }
                }
            };
        }
    } else if (evt.stop) {
        return {
            event: "content_block_stop",
            data: {
                type: "content_block_stop",
                index: 1
            }
        };
    }
    return null;
}

function startServer(portStr) {
    const port = parseInt(portStr) || 8080;
    
    const server = http.createServer((req, res) => {
        // Parse the URL pathname
        const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const pathname = reqUrl.pathname;

        // Health check ping for HEAD /
        if (req.method === 'HEAD' && pathname === '/') {
            res.writeHead(200);
            res.end();
            return;
        }

        // GET /health
        if (req.method === 'GET' && pathname === '/health') {
            res.writeHead(200, { 'Content-Type': 'text/plain' });
            res.end('OK');
            return;
        }
        
        // Models endpoint (frequently called by clients to verify permissions and list models)
        if (req.method === 'GET' && pathname === '/v1/models') {
            console.log(`[PROXY] Serving mock model list to validate model availability.`);
            const mockModels = {
                data: [
                    {
                        type: "model",
                        id: "claude-opus-4-8[1m]",
                        display_name: "Claude Opus 4.8 (1M context)",
                        created_at: "2026-05-14T00:00:00Z"
                    },
                    {
                        type: "model",
                        id: "claude-opus-4-8",
                        display_name: "Claude Opus 4.8",
                        created_at: "2026-05-14T00:00:00Z"
                    },
                    {
                        type: "model",
                        id: "claude-sonnet-4-6[1m]",
                        display_name: "Claude Sonnet 4.6 (1M context)",
                        created_at: "2026-05-14T00:00:00Z"
                    },
                    {
                        type: "model",
                        id: "claude-sonnet-4-6",
                        display_name: "Claude Sonnet 4.6",
                        created_at: "2026-05-14T00:00:00Z"
                    },
                    {
                        type: "model",
                        id: "claude-3-5-sonnet-20241022",
                        display_name: "Claude 3.5 Sonnet",
                        created_at: "2024-10-22T00:00:00Z"
                    }
                ],
                has_more: false
            };
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(mockModels));
            return;
        }
        
        if (req.method !== 'POST' || pathname !== '/v1/messages') {
            console.log(`[PROXY 404] Request to unsupported endpoint: ${req.method} ${req.url}`);
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('Not Found');
            return;
        }
        
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', async () => {
            try {
                let anthropicReq;
                try {
                    anthropicReq = JSON.parse(body);
                } catch (e) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: { message: "Invalid JSON request body" } }));
                    return;
                }
                
                console.log(`\n========================= Anthropic Request Model: ${anthropicReq.model}`);
                
                // Get Kiro token
                let token = readToken();
                
                // Call CodeWhisperer
                const cwReqBody = JSON.stringify(buildCodeWhispererRequest(anthropicReq, token));
                
                const performRequest = async (currentAccessToken) => {
                    const response = await fetch("https://codewhisperer.us-east-1.amazonaws.com/generateAssistantResponse", {
                        method: 'POST',
                        headers: {
                            'Authorization': 'Bearer ' + currentAccessToken,
                            'Content-Type': 'application/json',
                            'Accept': anthropicReq.stream ? 'text/event-stream' : 'application/json'
                        },
                        body: cwReqBody
                    });
                    return response;
                };
                
                let response = await performRequest(token.accessToken);
                
                // Auto-refresh token on 401/403
                if (response.status === 401 || response.status === 403) {
                    console.log("Token expired or unauthorized. Refreshing...");
                    token = await refreshToken();
                    response = await performRequest(token.accessToken);
                }
                
                if (!response.ok) {
                    const errorText = await response.text();
                    console.error(`CodeWhisperer error (${response.status}): ${errorText}`);
                    res.writeHead(response.status, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: { message: errorText, type: "api_error" } }));
                    return;
                }
                
                if (anthropicReq.stream) {
                    // Streaming response handling
                    res.writeHead(200, {
                        'Content-Type': 'text/event-stream',
                        'Cache-Control': 'no-cache',
                        'Connection': 'keep-alive',
                        'Access-Control-Allow-Origin': '*'
                    });
                    
                    const messageId = "msg_" + crypto.randomBytes(8).toString('hex');
                    
                    // Send message_start
                    const messageStart = {
                        type: "message_start",
                        message: {
                            id: messageId,
                            type: "message",
                            role: "assistant",
                            content: [],
                            model: anthropicReq.model,
                            stop_reason: null,
                            stop_sequence: null,
                            usage: { input_tokens: 10, output_tokens: 1 }
                        }
                    };
                    res.write(`event: message_start\ndata: ${JSON.stringify(messageStart)}\n\n`);
                    res.write(`event: ping\ndata: {"type":"ping"}\n\n`);
                    
                    // Send content_block_start
                    const contentStart = {
                        type: "content_block_start",
                        index: 0,
                        content_block: { type: "text", text: "" }
                    };
                    res.write(`event: content_block_start\ndata: ${JSON.stringify(contentStart)}\n\n`);
                    
                    const responseChunks = [];
                    const reader = response.body.getReader();
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        responseChunks.push(Buffer.from(value));
                    }
                    const fullBuffer = Buffer.concat(responseChunks);
                    console.log("Total stream body received:", fullBuffer.length);
                    
                    const events = [];
                    parseFrames(fullBuffer, (evt) => {
                        events.push(evt);
                    });
                    console.log("Total events parsed:", events.length);
                    
                    let textOutputLength = 0;
                    for (const evt of events) {
                        if (evt.content) {
                            textOutputLength += evt.content.length;
                        }
                        
                        const sse = convertAssistantEventToSSE(evt);
                        if (sse) {
                            res.write(`event: ${sse.event}\ndata: ${JSON.stringify(sse.data)}\n\n`);
                        }
                        
                        // Handle tool uses Stop
                        if (evt.toolUseId && evt.name && evt.stop) {
                            const toolDelta = {
                                type: "message_delta",
                                delta: { stop_reason: "tool_use", stop_sequence: null },
                                usage: { output_tokens: textOutputLength }
                            };
                            res.write(`event: message_delta\ndata: ${JSON.stringify(toolDelta)}\n\n`);
                        }
                    }
                    
                    // Finalize stream
                    res.write(`event: content_block_stop\ndata: {"index":0,"type":"content_block_stop"}\n\n`);
                    const finalDelta = {
                        type: "message_delta",
                        delta: { stop_reason: "end_turn", stop_sequence: null },
                        usage: { output_tokens: textOutputLength }
                    };
                    res.write(`event: message_delta\ndata: ${JSON.stringify(finalDelta)}\n\n`);
                    res.write(`event: message_stop\ndata: {"type":"message_stop"}\n\n`);
                    res.end();
                    
                    console.log(`=== Stream ended successfully. Output tokens: ${textOutputLength} ===`);
                } else {
                    // Non-streaming response handling
                    const responseChunks = [];
                    const reader = response.body.getReader();
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        responseChunks.push(Buffer.from(value));
                    }
                    
                    const fullBuffer = Buffer.concat(responseChunks);
                    const contexts = [];
                    let accumulatedText = "";
                    let partialJsonStr = "";
                    let toolUseId = "";
                    let toolName = "";
                    
                    parseFrames(fullBuffer, (evt) => {
                        if (evt.content) {
                            accumulatedText += evt.content;
                        } else if (evt.toolUseId && evt.name && !evt.stop) {
                            toolUseId = evt.toolUseId;
                            toolName = evt.name;
                            if (evt.input) {
                                partialJsonStr += evt.input;
                            }
                        } else if (evt.stop) {
                            let toolInput = {};
                            try {
                                if (partialJsonStr) {
                                    toolInput = JSON.parse(partialJsonStr);
                                }
                            } catch (e) {}
                            
                            contexts.push({
                                type: "tool_use",
                                id: toolUseId,
                                name: toolName,
                                input: toolInput
                            });
                        }
                    });
                    
                    if (accumulatedText) {
                        contexts.push({
                            type: "text",
                            text: accumulatedText
                        });
                    }
                    
                    const anthropicResp = {
                        content: contexts,
                        model: anthropicReq.model,
                        role: "assistant",
                        stop_reason: "end_turn",
                        stop_sequence: null,
                        type: "message",
                        usage: {
                            input_tokens: 10,
                            output_tokens: accumulatedText.length
                        }
                    };
                    
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify(anthropicResp));
                    
                    console.log(`=== Non-stream request ended. Output tokens: ${accumulatedText.length} ===`);
                }
            } catch (err) {
                console.error("General error handling request:", err);
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: { message: "Internal server error: " + err.message } }));
            }
        });
    });
    
    console.log(`Kiro Proxy Server listening on port ${port}...`);
    server.listen(port);
}

// CLI Routing
const args = process.argv.slice(2);
const command = args[0] || '';

switch (command) {
    case 'read':
        console.log(readToken());
        break;
    case 'refresh':
        refreshToken();
        break;
    case 'export':
        exportEnvVars();
        break;
    case 'claude':
        setClaude();
        break;
    case 'server':
        startServer(args[1] || '8080');
        break;
    default:
        console.log("Usage:");
        console.log("  node proxy.js read          - Show current token");
        console.log("  node proxy.js refresh       - Force refresh token");
        console.log("  node proxy.js export        - Output environment variables");
        console.log("  node proxy.js claude        - Bypass Claude Code onboarding");
        console.log("  node proxy.js server [port] - Start local Anthropic API proxy server");
        process.exit(1);
}
