import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Model } from 'mongoose';
import { Server, Socket } from 'socket.io';
import { Role } from '../common/enums/role.enum';
import { JwtPayload } from '../common/interfaces/auth-user.interface';
import { User, UserDocument } from '../users/schemas/user.schema';

export interface RequestChangedPayload {
  requestId: string;
  status: string;
  currentStage: number | null;
  currentVersionNumber: number;
  guardVersion: number;
  action: 'submitted' | 'approved' | 'rejected' | 'returned' | 'version_created';
  timestamp: string;
}

export interface ApprovalPendingPayload {
  approvalId: string;
  requestId: string;
  requestTitle: string;
  stageNumber: number;
  versionNumber: number;
  timestamp: string;
}

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  },
})
export class EventsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  afterInit(server: Server): void {
    server.use(async (socket: Socket, next) => {
      try {
        const token = this.extractToken(socket);
        if (!token) {
          return next(new Error('UNAUTHORIZED'));
        }
        const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
        socket.data.user = {
          id: payload.sub,
          email: payload.email,
          fullName: payload.fullName,
          role: payload.role,
          reviewerStage: payload.reviewerStage ?? null,
        };
        return next();
      } catch {
        return next(new Error('UNAUTHORIZED'));
      }
    });
  }

  async handleConnection(client: Socket): Promise<void> {
    const user = client.data?.user;
    if (!user?.id) {
      client.disconnect(true);
      return;
    }

    const room = `user:${user.id}`;
    await client.join(room);
    this.logger.debug(`Socket ${client.id} joined personal room ${room}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.debug(`Socket ${client.id} disconnected`);
  }

  private extractToken(socket: Socket): string | null {
    const authToken = socket.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim().length > 0) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const headerAuth = socket.handshake.headers?.authorization;
    if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
      return headerAuth.slice(7).trim();
    }

    return null;
  }

  async emitRequestChanged(
    participantUserIds: Array<string | null | undefined>,
    payload: RequestChangedPayload,
  ): Promise<void> {
    if (!this.server) return;

    const admins = await this.userModel
      .find({ role: Role.Admin })
      .select({ _id: 1 })
      .lean();

    const uniqueTargets = new Set<string>();
    for (const id of participantUserIds) {
      if (id) uniqueTargets.add(id);
    }
    for (const admin of admins) {
      uniqueTargets.add(admin._id.toString());
    }

    for (const userId of uniqueTargets) {
      this.server.to(`user:${userId}`).emit('request.changed', payload);
    }
  }

  emitApprovalPending(reviewerId: string, payload: ApprovalPendingPayload): void {
    if (!this.server || !reviewerId) return;
    this.server.to(`user:${reviewerId}`).emit('approval.pending', payload);
  }
}
