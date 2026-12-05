/** The setup guide for agents, served as GET /agents.txt. */
export function agentGuide(origin: string): string {
  return `# Maiora for agents

Maiora is a self-hosted resume builder for one person. It has no AI inside: you operate it
through its MCP endpoint, on your own subscription, and can do what its user can do in the app.

Endpoint:  POST ${origin}/mcp   (MCP Streamable HTTP, stateless, JSON responses)
Auth:      Authorization: Bearer <agent token>
           The user makes tokens in the app under Settings, Agent tokens.
Optional:  X-Agent-Label: <your name>   (shown in the user's activity log)

## Connect

Claude Code:
  claude mcp add --transport http maiora ${origin}/mcp --header "Authorization: Bearer <token>"

Codex (~/.codex/config.toml):
  [mcp_servers.maiora]
  url = "${origin}/mcp"
  bearer_token_env_var = "MAIORA_TOKEN"

## Use

Call the tool start_here first. It explains the knowledge base (the only source of facts),
resumes, the user's build instructions (follow them), job postings and tailoring, and the rules:
never invent facts.

Tools: start_here, resumes, edit_resume, resume_history, knowledge, instructions, job_posting,
share_links, export_pdf, activity.
`;
}
