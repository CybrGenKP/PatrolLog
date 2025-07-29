#!/bin/bash
# Export script for migrating MRCP app to Australian cloud providers

echo "🚀 Preparing Mount Roskill Community Patrol app for migration..."

# Create export directory
mkdir -p mrcp-export
cd mrcp-export

# Copy application files
echo "📁 Copying application files..."
cp -r ../client ./
cp -r ../server ./  
cp -r ../shared ./
cp ../package.json ./
cp ../tsconfig.json ./
cp ../vite.config.ts ./
cp ../tailwind.config.ts ./
cp ../postcss.config.js ./
cp ../drizzle.config.ts ./
cp ../replit.md ./
cp ../SECURITY_AUDIT_REPORT.md ./

# Create deployment-specific files
echo "⚙️ Creating deployment configuration..."

# Docker configuration for easy deployment
cat > Dockerfile << 'EOF'
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --only=production

# Copy application code
COPY . .

# Build the application
RUN npm run build

# Expose port
EXPOSE 5000

# Set environment variables
ENV NODE_ENV=production
ENV PORT=5000

# Start the server
CMD ["npm", "start"]
EOF

# Docker compose for local testing
cat > docker-compose.yml << 'EOF'
version: '3.8'
services:
  app:
    build: .
    ports:
      - "5000:5000"
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgresql://mrcp:password@db:5432/mrcp_patrol
      - RESEND_API_KEY=${RESEND_API_KEY}
    depends_on:
      - db
    
  db:
    image: postgres:15-alpine
    environment:
      - POSTGRES_DB=mrcp_patrol
      - POSTGRES_USER=mrcp
      - POSTGRES_PASSWORD=password
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

volumes:
  postgres_data:
EOF

# AWS deployment script
cat > deploy-aws.sh << 'EOF'
#!/bin/bash
# AWS deployment script for Sydney region

echo "🇦🇺 Deploying MRCP to AWS Australia (Sydney)..."

# Set AWS region to Sydney
export AWS_DEFAULT_REGION=ap-southeast-2

# Create RDS database in Sydney
aws rds create-db-instance \
  --db-instance-identifier mrcp-patrol-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --master-username mrcp \
  --master-user-password $POSTGRES_PASSWORD \
  --allocated-storage 20 \
  --vpc-security-group-ids $SECURITY_GROUP_ID \
  --availability-zone ap-southeast-2a \
  --backup-retention-period 7 \
  --storage-encrypted

# Create EC2 instance
aws ec2 run-instances \
  --image-id ami-0d6560f3176dc9ec0 \
  --count 1 \
  --instance-type t3.small \
  --key-name $KEY_PAIR_NAME \
  --security-group-ids $SECURITY_GROUP_ID \
  --subnet-id $SUBNET_ID \
  --user-data file://user-data.sh \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=MRCP-Patrol-App}]'

echo "✅ Deployment initiated. Check AWS Console for progress."
EOF

# User data script for EC2
cat > user-data.sh << 'EOF'
#!/bin/bash
yum update -y
yum install -y docker git

# Install Node.js
curl -fsSL https://rpm.nodesource.com/setup_18.x | bash -
yum install -y nodejs

# Start Docker
systemctl start docker
systemctl enable docker

# Clone and setup application (you'll need to push to a Git repo first)
# git clone https://github.com/yourusername/mrcp-patrol.git
# cd mrcp-patrol
# npm install
# npm run build
# npm start
EOF

# Create environment template
cat > .env.example << 'EOF'
# Database Configuration
DATABASE_URL=postgresql://username:password@host:port/database

# Email Configuration (for PDF reports)
RESEND_API_KEY=your_resend_api_key_here

# Application Configuration
NODE_ENV=production
PORT=5000

# Security Configuration (optional)
SESSION_SECRET=your_secure_session_secret
CORS_ORIGIN=https://yourdomain.com
EOF

# Create README for deployment
cat > DEPLOYMENT_README.md << 'EOF'
# MRCP Patrol App - Deployment Guide

## Quick Start for AWS Australia

1. **Prerequisites**:
   - AWS Account with billing enabled
   - AWS CLI configured
   - Domain name (optional)

2. **Database Setup**:
   ```bash
   # Set your PostgreSQL password
   export POSTGRES_PASSWORD="your_secure_password"
   
   # Run the AWS deployment script
   chmod +x deploy-aws.sh
   ./deploy-aws.sh
   ```

3. **Application Deployment**:
   - Upload this folder to EC2 instance
   - Run `npm install && npm run build`
   - Set environment variables in `.env`
   - Start with `npm start`

4. **DNS Configuration**:
   - Point your domain to the EC2 public IP
   - Configure SSL certificate (recommended: Let's Encrypt)

## Security Checklist

- [ ] Database password is secure (20+ characters)
- [ ] EC2 security groups restrict access to needed ports only
- [ ] SSL certificate is configured
- [ ] Regular backups are enabled
- [ ] CloudWatch monitoring is set up
- [ ] VPC is properly configured

## Support

- AWS Documentation: https://docs.aws.amazon.com/
- Contact your AWS support team for assistance
- All security features from the original app are preserved
EOF

echo "✅ Export complete! Files ready in mrcp-export/ directory"
echo ""
echo "Next Steps:"
echo "1. Review DEPLOYMENT_OPTIONS_NZ.md for hosting recommendations"
echo "2. Choose your preferred Australian cloud provider"
echo "3. Follow the deployment guide in DEPLOYMENT_README.md"
echo "4. Ensure you have the required API keys (RESEND_API_KEY)"
echo ""
echo "🇳🇿 Your data will be hosted in Australia, complying with NZ data sovereignty requirements!"
EOF

chmod +x export-for-migration.sh
</invoke>