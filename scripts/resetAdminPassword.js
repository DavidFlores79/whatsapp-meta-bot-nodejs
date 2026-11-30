require('dotenv').config();
const readline = require('readline');
const mongoose = require('mongoose');
const Agent = require('../src/models/Agent');
const authService = require('../src/services/authService');

const DEFAULT_EMAIL = 'admin@luxfree.com';
const MIN_PASSWORD_LENGTH = 8;

const USAGE = `
Usage:
  npm run reset-admin                                  # prompts for the new password (hidden)
  npm run reset-admin -- --email agent@company.com     # reset another agent
  ADMIN_RESET_PASSWORD='NewPass123' npm run reset-admin   # non-interactive

Options:
  --email <email>     Agent to reset (default: ${DEFAULT_EMAIL}, or ADMIN_EMAIL env)
  --password <pass>   New password (avoid: it stays in shell history; prefer the prompt)
  --help              Show this help
`;

function parseArgs(argv) {
    const args = {};
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') {
            args.help = true;
        } else if (arg === '--email' || arg === '--password') {
            const value = argv[i + 1];
            // Passwords may legitimately start with "--"; emails never do
            if (!value || (arg === '--email' && value.startsWith('--'))) {
                throw new Error(`Missing value for ${arg}`);
            }
            args[arg.slice(2)] = value;
            i++;
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    return args;
}

function promptHidden(question) {
    return new Promise((resolve, reject) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
        let answered = false;
        // Suppress echo of typed characters while keeping the prompt visible
        rl._writeToOutput = (text) => {
            if (text.includes(question)) rl.output.write(text);
        };
        // Ctrl+C / Ctrl+D must abort with an error, not leave the promise pending
        rl.on('SIGINT', () => rl.close());
        rl.on('close', () => {
            if (!answered) {
                process.stdout.write('\n');
                reject(new Error('Aborted by user'));
            }
        });
        rl.question(question, (answer) => {
            answered = true;
            rl.close();
            process.stdout.write('\n');
            resolve(answer);
        });
    });
}

async function resolvePassword(cliPassword) {
    if (cliPassword) return cliPassword;
    if (process.env.ADMIN_RESET_PASSWORD) return process.env.ADMIN_RESET_PASSWORD;

    if (!process.stdin.isTTY) {
        throw new Error('No password given. Use the prompt in a terminal, ADMIN_RESET_PASSWORD, or --password.');
    }

    const password = await promptHidden('🔑 New password: ');
    const confirmation = await promptHidden('🔑 Confirm password: ');
    if (password !== confirmation) {
        throw new Error('Passwords do not match');
    }
    return password;
}

async function resetAdminPassword() {
    let exitCode = 0;
    try {
        const args = parseArgs(process.argv.slice(2));
        if (args.help) {
            console.log(USAGE);
            return;
        }

        const email = (args.email || process.env.ADMIN_EMAIL || DEFAULT_EMAIL).trim().toLowerCase();
        const newPassword = await resolvePassword(args.password);

        if (newPassword.length < MIN_PASSWORD_LENGTH) {
            throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
        }

        await mongoose.connect(process.env.MONGODB, {
            useNewUrlParser: true,
            useUnifiedTopology: true
        });
        console.log('✅ Connected to MongoDB\n');

        const agent = await Agent.findOne({ email });
        if (!agent) {
            console.log(`❌ Agent not found: ${email}`);
            console.log('   Run: npm run create-admin');
            exitCode = 1;
            return;
        }

        // updateOne (not save) so unrelated required fields, e.g. a missing
        // phoneNumber on a legacy admin, don't block the reset
        const hashedPassword = await authService.hashPassword(newPassword);
        await Agent.updateOne(
            { _id: agent._id },
            { $set: { password: hashedPassword, refreshTokens: [] } } // Log out all existing sessions
        );

        console.log('🎉 Password reset successfully!');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`📧 Email:    ${agent.email}`);
        console.log(`👤 Name:     ${agent.firstName} ${agent.lastName}`);
        console.log(`🔐 Role:     ${agent.role}`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('All existing sessions for this agent were logged out.\n');
    } catch (error) {
        console.error(`❌ Error: ${error.message}`);
        if (error.message.startsWith('Unknown argument') || error.message.startsWith('Missing value')) {
            console.log(USAGE);
        }
        exitCode = 1;
    } finally {
        await mongoose.disconnect().catch(() => {});
        process.exit(exitCode);
    }
}

resetAdminPassword();
