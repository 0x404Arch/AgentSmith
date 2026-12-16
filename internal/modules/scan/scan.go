package scan

import (
	"os"
	"path/filepath"
	"sort"
	"strings"

	"agentsmith/internal/domain/result"
)

type Output struct {
	result.Envelope
	Root               string   `json:"root"`
	Files              int      `json:"files"`
	Directories        int      `json:"directories"`
	Languages          []string `json:"languages"`
	Technologies       []string `json:"technologies"`
	SkippedDirectories []string `json:"skipped_directories"`
	Warnings           []string `json:"warnings,omitempty"`
}

var skipped = map[string]bool{".git": true, "node_modules": true, "vendor": true, "dist": true, "build": true, "bin": true, ".next": true, "coverage": true}

func Run(root string) (Output, error) {
	abs, err := filepath.Abs(root)
	if err != nil {
		return Output{}, err
	}
	info, err := os.Stat(abs)
	if err != nil {
		return Output{}, err
	}
	if !info.IsDir() {
		return Output{}, os.ErrInvalid
	}
	langs, tech := map[string]bool{}, map[string]bool{}
	out := Output{Envelope: result.New("scan"), Root: abs, SkippedDirectories: []string{}}
	count := 0
	err = filepath.WalkDir(abs, func(path string, d os.DirEntry, walkErr error) error {
		if walkErr != nil {
			out.Warnings = append(out.Warnings, walkErr.Error())
			return nil
		}
		rel, _ := filepath.Rel(abs, path)
		if d.IsDir() {
			if rel != "." && skipped[d.Name()] {
				out.SkippedDirectories = append(out.SkippedDirectories, rel)
				return filepath.SkipDir
			}
			if rel != "." {
				out.Directories++
			}
			return nil
		}
		count++
		if count > 20000 {
			return filepath.SkipAll
		}
		ext := strings.ToLower(filepath.Ext(path))
		switch ext {
		case ".go":
			langs["Go"] = true
		case ".ts", ".tsx":
			langs["TypeScript"] = true
		case ".js", ".jsx":
			langs["JavaScript"] = true
		case ".py":
			langs["Python"] = true
		case ".rs":
			langs["Rust"] = true
		case ".java":
			langs["Java"] = true
		case ".cs":
			langs["C#"] = true
		case ".dart":
			langs["Dart"] = true
		case ".cpp", ".cc", ".cxx", ".hpp":
			langs["C++"] = true
		case ".c":
			langs["C"] = true
		}
		switch d.Name() {
		case "go.mod":
			tech["Go Modules"] = true
		case "package.json":
			tech["Node.js"] = true
		case "pyproject.toml", "requirements.txt":
			tech["Python tooling"] = true
		case "Cargo.toml":
			tech["Cargo"] = true
		case "Dockerfile":
			tech["Docker"] = true
		case "docker-compose.yml", "compose.yaml":
			tech["Docker Compose"] = true
		case "manage.py":
			tech["Django"] = true
		case "vite.config.ts", "vite.config.js":
			tech["Vite"] = true
		case "next.config.js", "next.config.ts", "next.config.mjs":
			tech["Next.js"] = true
		}
		return nil
	})
	if err != nil {
		return Output{}, err
	}
	out.Files = count
	for k := range langs {
		out.Languages = append(out.Languages, k)
	}
	for k := range tech {
		out.Technologies = append(out.Technologies, k)
	}
	sort.Strings(out.Languages)
	sort.Strings(out.Technologies)
	sort.Strings(out.SkippedDirectories)
	if count >= 20000 {
		out.Warnings = append(out.Warnings, "file traversal limit reached (20,000 files)")
	}
	return out, nil
}
