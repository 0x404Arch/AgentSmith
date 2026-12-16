package compress

import "testing"

func TestRunRemovesDuplicateLines(t *testing.T) {
	r := Run("alpha\nalpha\nbeta\n")
	if r.RemovedDuplicateLines != 1 {
		t.Fatalf("got %d", r.RemovedDuplicateLines)
	}
}
