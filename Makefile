# Mainline — dev / backend / deploy
# cargo is installed via rustup and is NOT on the default shell PATH.
SHELL      := /bin/bash
DESKTOP    := apps/desktop
APP_NAME   := Mainline.app
BUNDLE     := $(DESKTOP)/src-tauri/target/release/bundle/macos/$(APP_NAME)
INSTALL_DIR:= /Applications
CARGO_BIN  := $(HOME)/.cargo/bin
COMPOSE    := docker compose -f infra/docker-compose.yml

.PHONY: help db api backend down dev build deploy test
.DEFAULT_GOAL := help

help: ## list targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

## --- backend ---
db: ## start Postgres (docker compose, detached)
	$(COMPOSE) up -d

api: db ## start Postgres + FastAPI (foreground, --reload)
	uv run uvicorn mainline_api.main:app --app-dir apps/api --reload --port 8770

backend: api ## alias: bring up the whole backend (db + api)

down: ## stop Postgres
	$(COMPOSE) down

## --- desktop ---
dev: ## tauri dev (frontend + rust hot reload)
	cd $(DESKTOP) && PATH="$(CARGO_BIN):$$PATH" npm run tauri -- dev

build: ## build the release .app bundle
	cd $(DESKTOP) && PATH="$(CARGO_BIN):$$PATH" npm run tauri build

deploy: build ## build + install to /Applications (Raycast/Spotlight indexed)
	rm -rf "$(INSTALL_DIR)/$(APP_NAME)"
	cp -R "$(BUNDLE)" "$(INSTALL_DIR)/"
	@echo "Installed $(APP_NAME) → $(INSTALL_DIR)"

## --- tests ---
test: ## run pytest (needs db up + mainline_test created)
	uv run pytest
