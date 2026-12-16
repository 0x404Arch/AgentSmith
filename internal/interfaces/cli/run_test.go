package cli

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestVersion(t *testing.T) {
	var out, errOut bytes.Buffer
	old := Version
	Version = "1.2.3"
	defer func() { Version = old }()

	if code := Run([]string{"--version"}, &out, &errOut); code != 0 {
		t.Fatalf("exit code = %d, stderr = %q", code, errOut.String())
	}
	if got := strings.TrimSpace(out.String()); got != "agentsmith 1.2.3" {
		t.Fatalf("unexpected version output %q", got)
	}
}

func TestUnknownRootCommand(t *testing.T) {
	var out, errOut bytes.Buffer
	if code := Run([]string{"frobnicate"}, &out, &errOut); code != 2 {
		t.Fatalf("exit code = %d, want 2", code)
	}
	if !strings.Contains(errOut.String(), "unknown root command") {
		t.Fatalf("unexpected stderr %q", errOut.String())
	}
}

func TestScanEmitsJSON(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "main.go"), []byte("package main"), 0o600); err != nil {
		t.Fatal(err)
	}

	var out, errOut bytes.Buffer
	code := Run([]string{"prompt-linter", "scan", dir, "--format", "json"}, &out, &errOut)
	if code != 0 {
		t.Fatalf("exit code = %d, stderr = %q", code, errOut.String())
	}
	var payload struct {
		SchemaVersion string   `json:"schema_version"`
		Capability    string   `json:"capability"`
		Languages     []string `json:"languages"`
	}
	if err := json.Unmarshal(out.Bytes(), &payload); err != nil {
		t.Fatalf("invalid JSON: %v", err)
	}
	if payload.SchemaVersion != "1.0" || payload.Capability != "scan" {
		t.Fatalf("unexpected envelope: %+v", payload)
	}
	if len(payload.Languages) != 1 || payload.Languages[0] != "Go" {
		t.Fatalf("unexpected languages: %v", payload.Languages)
	}
}

func TestFlagAfterPositional(t *testing.T) {
	args := normalizeArgs([]string{"file.md", "--format", "json", "--stdin"}, map[string]bool{"format": true}, map[string]bool{"stdin": true})
	want := []string{"--format", "json", "--stdin", "file.md"}
	if strings.Join(args, " ") != strings.Join(want, " ") {
		t.Fatalf("got %v, want %v", args, want)
	}
}
