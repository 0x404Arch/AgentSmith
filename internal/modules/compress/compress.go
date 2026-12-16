package compress

import (
	"agentsmith/internal/domain/result"
	"strings"
)

type Output struct {
	result.Envelope
	OriginalBytes         int     `json:"original_bytes"`
	CompressedBytes       int     `json:"compressed_bytes"`
	EstimatedTokensBefore int     `json:"estimated_tokens_before"`
	EstimatedTokensAfter  int     `json:"estimated_tokens_after"`
	ReductionPercent      float64 `json:"reduction_percent"`
	Text                  string  `json:"text"`
	RemovedDuplicateLines int     `json:"removed_duplicate_lines"`
}

func Run(input string) Output {
	lines := strings.Split(strings.ReplaceAll(input, "\r\n", "\n"), "\n")
	outLines := make([]string, 0, len(lines))
	seen := map[string]bool{}
	removed := 0
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			if len(outLines) > 0 && outLines[len(outLines)-1] == "" {
				continue
			}
			outLines = append(outLines, "")
			continue
		}
		// Exact repeated non-empty lines are removed conservatively.
		if seen[trimmed] {
			removed++
			continue
		}
		seen[trimmed] = true
		outLines = append(outLines, trimmed)
	}
	compressed := strings.TrimSpace(strings.Join(outLines, "\n"))
	before, after := estimate(input), estimate(compressed)
	pct := 0.0
	if len(input) > 0 {
		pct = float64(len(input)-len(compressed)) * 100 / float64(len(input))
	}
	return Output{Envelope: result.New("compress"), OriginalBytes: len(input), CompressedBytes: len(compressed), EstimatedTokensBefore: before, EstimatedTokensAfter: after, ReductionPercent: pct, Text: compressed, RemovedDuplicateLines: removed}
}

// Estimate is a rough heuristic, not a provider tokenizer: approximately one token per four bytes.
func estimate(s string) int {
	if len(s) == 0 {
		return 0
	}
	return (len(s) + 3) / 4
}
