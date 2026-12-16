BINARY := as
.PHONY: build test vet fmt clean npm-binaries npm-pack
build:
	mkdir -p bin
	go build -o bin/$(BINARY) ./cmd/as
test:
	go test ./...
vet:
	go vet ./...
fmt:
	gofmt -w $$(find . -name '*.go' -type f)
clean:
	rm -rf bin adapters/npm/vendor adapters/npm/*.tgz
npm-binaries:
	bash adapters/npm/scripts/build-binaries.sh
npm-pack: npm-binaries
	cd adapters/npm && npm pack
