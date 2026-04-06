# Contributing to AeroGrid

Thank you for your interest in contributing to AeroGrid! We welcome contributions from the community.

## Code of Conduct

Please be respectful and constructive in all interactions.

## Getting Started

1. **Fork** the repository
2. **Clone** your fork locally:
   ```bash
   git clone https://github.com/YOUR-USERNAME/aerogrid.git
   cd aerogrid
   ```

3. **Create a feature branch**:
   ```bash
   git checkout -b feature/your-feature-name
   ```

4. **Set up development environment**:
   ```bash
   npm install
   docker compose up -d  # Start local infrastructure
   npm run build:backend
   npm run dev:backend
   ```

## Development Workflow

### Backend Development
- TypeScript in `apps/backend/src`
- Build: `npm run build:backend`
- Dev server: `npm run dev:backend`
- Tests: `npm run test:backend` (if available)

### Smart Contracts
- Solidity in `apps/contracts/contracts`
- Build: `npm run build:contracts`
- Tests: `npm run test:contracts`
- Deploy: `npm run deploy:contracts`

### Production Deployment
```bash
npm run prod:up      # Start production stack
npm run prod:preflight  # Validate configuration
npm run prod:down    # Stop stack
```

## Testing

- Run backend tests: `npm run test:backend`
- Run contract tests: `npm run test:contracts`
- Run preflight checks: `npm run prod:preflight`

## Commit Guidelines

- Use clear, descriptive commit messages
- Reference issues when applicable: `Fix #123`
- Keep commits atomic and focused

## Pull Request Process

1. Update documentation for any behavioral changes
2. Ensure all tests pass
3. Add a clear description of your changes
4. Link related issues

## Code Style

- TypeScript: Use strict mode
- Format: Prettier (auto-formatted)
- Linting: ESLint rules enforced

## Reporting Issues

- Use GitHub Issues for bug reports
- Include steps to reproduce
- Provide environment details (OS, Node version, etc.)

## Questions?

- Check existing documentation in `/docs`
- Review runbooks in `/ops`

Thank you for contributing!
