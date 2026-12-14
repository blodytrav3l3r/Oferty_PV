const { isUnsafeDefaultAdminPassword } = require('../dist/src/middleware/auth.js');

process.stdout.write(
    `SOK_ADMIN_SECRET_UNSAFE=${isUnsafeDefaultAdminPassword(process.env.DEFAULT_ADMIN_PASSWORD)}\n`
);
