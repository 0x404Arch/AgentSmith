package scan

import (
	"os"
	"path/filepath"
	"testing"
)

func TestRunDetectsGo(t *testing.T) {
	d := t.TempDir()
	if err := os.WriteFile(filepath.Join(d, "main.go"), []byte("package main"), 0600); err != nil {
		t.Fatal(err)
	}
	r, e := Run(d)
	if e != nil {
		t.Fatal(e)
	}
	if r.Files != 1 || len(r.Languages) != 1 || r.Languages[0] != "Go" {
		t.Fatalf("unexpected result: %+v", r)
	}
}
