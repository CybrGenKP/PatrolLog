# Mount Roskill Community Patrol - Deployment Guide

## Environment Variables Required for Production

Before deploying this application, you must configure the following environment variables in your Replit deployment secrets:

### Required Variables

1. **DATABASE_URL** (Required)
   - PostgreSQL connection string
   - Format: `postgresql://username:password@host:port/database`
   - Ensure your PostgreSQL database is provisioned and accessible

2. **RESEND_API_KEY** (Required for Email Reports)
   - API key from Resend service for sending patrol report emails
   - Get your key from: https://resend.com/api-keys
   - Format: `re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`

### Optional Variables

3. **SESSION_SECRET** (Reserved for Future Use)
   - Not currently used but reserved for session management features
   - Generate a secure random string (32+ characters)

## How to Configure Environment Variables

### In Replit Deployments:

1. Go to your Repl settings
2. Navigate to the "Secrets" tab  
3. Add each required environment variable:
   - Key: `DATABASE_URL`
   - Value: Your PostgreSQL connection string
   - Key: `RESEND_API_KEY` 
   - Value: Your Resend API key

### Verification

The application will check for required environment variables on startup:

- ✅ **Development Mode**: Missing variables show warnings but allow startup
- ❌ **Production Mode**: Missing variables cause startup failure with clear error messages

## Database Setup

1. Ensure your PostgreSQL database is created and accessible
2. The application will automatically create required tables on first startup
3. Database schema is managed through Drizzle ORM

## Email Service Setup

1. Sign up for a Resend account at https://resend.com
2. Create an API key in your Resend dashboard
3. Add the API key to your deployment secrets as `RESEND_API_KEY`
4. **Important**: For production use, verify your email domain:
   - Go to https://resend.com/domains
   - Add your domain (e.g., mrcp.nz)
   - Follow DNS verification steps
   - Update the sender email in the application to use your verified domain
5. Test the email functionality with a patrol report export

### Email Domain Verification

**Current Configuration**: The application uses `info@cybrgen.nz` as the sender address, which is a verified domain with Resend.

**Production Status**: ✅ READY - Can send emails to any recipient address

**For Custom Domain**: To use your own domain (e.g., patrol@mrcp.nz):
- Verify your domain at resend.com/domains
- Update the default sender email in both `server/email-service.ts` and `client/src/pages/patrol-session.tsx`
- Configure DNS records as required by Resend

## Troubleshooting Deployment Errors

### "Production secrets not configured"
- **Cause**: Missing `DATABASE_URL` or `RESEND_API_KEY`
- **Solution**: Add the missing environment variables to your deployment secrets

### "Database connection failed"
- **Cause**: Invalid `DATABASE_URL` or database not accessible
- **Solution**: Verify your PostgreSQL database is running and the connection string is correct

### "Email service not configured"
- **Cause**: Missing or invalid `RESEND_API_KEY`
- **Solution**: Add a valid Resend API key to your deployment secrets

## Production Checklist

- [ ] PostgreSQL database is provisioned and accessible
- [ ] `DATABASE_URL` environment variable is configured
- [ ] `RESEND_API_KEY` environment variable is configured  
- [ ] Database connection is tested and working
- [ ] Email service is tested and working
- [ ] Application starts without environment variable errors
- [ ] All core features are functional in production environment

## Support

If you encounter deployment issues:
1. Check the application logs for specific error messages
2. Verify all required environment variables are properly configured
3. Test database and email service connectivity independently
4. Contact Replit support for platform-specific deployment issues