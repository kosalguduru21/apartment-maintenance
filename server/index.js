import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import propertyRoutes from './routes/properties.js';
import invitationRoutes from './routes/invitations.js';
import membershipRoutes from './routes/memberships.js';
import communityRoutes from './routes/community.js';
import workOrderRoutes from './routes/workOrders.js';
import assignmentRoutes from './routes/assignments.js';
import documentRoutes from './routes/documents.js';
import relatedRoutes from './routes/related.js';
import photoRoutes from './routes/photos.js';
import chatRoutes from './routes/chat.js';
import agentRoutes from './routes/agent.js';
import approvalRoutes from './routes/approvals.js';
import { checkOrigin } from './middleware/auth.js';
import { errorHandler } from './middleware/errors.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());
app.use(checkOrigin);

app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.json({ server: 'ok', database: connected ? 'connected' : 'disconnected' });
});

app.use('/api', communityRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/properties', documentRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/memberships', membershipRoutes);
app.use('/api/work-orders', relatedRoutes);
app.use('/api/work-orders', photoRoutes);
app.use('/api/work-orders', workOrderRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/maintenance-chat', chatRoutes);
app.use('/api/scheduling-agent', agentRoutes);
app.use('/api/approvals', approvalRoutes);
app.use(errorHandler);

try {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB connected');
  const port = process.env.PORT || 5000;
  app.listen(port, (error) => {
    if (error) throw error;
    console.log(`Server running on http://localhost:${port}`);
  });
} catch (error) {
  console.error('Could not start:', error.message);
  process.exit(1);
}
