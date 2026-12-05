---
name: script-studio
description: Read the local Script Studio example project or add its next season and first episode.
---

# Script Studio

Use the `script-studio` MCP tools when the author wants to read or update the local example.

- Call `script_studio_capabilities` with `{}` to see which operations are available.
- Call `script_studio_get_project_hierarchy` with `{}` to read the example project, seasons, and episodes.
- Call `script_studio_create_season` with `{}` to add the next season and its first episode. Pass `title`, `firstEpisodeTitle`, or both only when the author supplies them. The tool fills in the remaining fields.

Report the titles and positions from the tool response. Preserve the error code if the call fails. After `revision-conflict`, read the example again and show the updated target for the author to confirm. If the outcome is unknown, read the hierarchy to check for the addition before issuing a new call.

State that the result belongs to the Codex plugin's in-memory example and resets when its MCP server restarts. Report only capabilities and changes confirmed by the tools.
