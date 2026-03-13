import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// All routes require auth
router.use(authMiddleware);

// List user's documents
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const documents = await prisma.document.findMany({
      where: { ownerId: req.userId!, trashedAt: null },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true, title: true, shareMode: true, shareLink: true,
        ownerId: true, trashedAt: true, createdAt: true, updatedAt: true,
      },
    });
    res.json(documents);
  } catch (err) {
    console.error('List documents error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// List trashed documents
router.get('/trash', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const documents = await prisma.document.findMany({
      where: { ownerId: req.userId!, trashedAt: { not: null } },
      orderBy: { trashedAt: 'desc' },
    });
    res.json(documents);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create document
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { title } = req.body;
    const document = await prisma.document.create({
      data: {
        title: title || 'Untitled Document',
        content: { type: 'doc', content: [{ type: 'paragraph' }] },
        ownerId: req.userId!,
      },
    });
    res.status(201).json(document);
  } catch (err) {
    console.error('Create document error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get document
router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    // Check access
    if (document.ownerId !== req.userId && document.shareMode === 'private') {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.json(document);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update document
router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    if (document.ownerId !== req.userId && document.shareMode !== 'link-edit') {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const { title, content } = req.body;
    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: {
        ...(title !== undefined && { title }),
        ...(content !== undefined && { content }),
      },
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Soft delete (trash)
router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document || document.ownerId !== req.userId) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    await prisma.document.update({
      where: { id: req.params.id },
      data: { trashedAt: new Date() },
    });

    res.json({ message: 'Moved to trash' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Restore from trash
router.post('/:id/restore', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document || document.ownerId !== req.userId) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    await prisma.document.update({
      where: { id: req.params.id },
      data: { trashedAt: null },
    });

    res.json({ message: 'Restored' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Permanent delete
router.delete('/:id/permanent', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document || document.ownerId !== req.userId) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    await prisma.document.delete({ where: { id: req.params.id } });
    res.json({ message: 'Permanently deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update share settings
router.put('/:id/share', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document || document.ownerId !== req.userId) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    const { shareMode } = req.body;
    const shareLink = shareMode !== 'private' ? (document.shareLink || uuidv4()) : null;

    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: { shareMode, shareLink },
    });

    res.json({ shareMode: updated.shareMode, shareLink: updated.shareLink });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- Versions ---

// List versions
router.get('/:id/versions', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const versions = await prisma.version.findMany({
      where: { documentId: req.params.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, documentId: true, title: true, createdAt: true },
    });
    res.json(versions);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create version
router.post('/:id/versions', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });

    if (!document) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    const { title } = req.body;
    const version = await prisma.version.create({
      data: {
        documentId: req.params.id,
        content: document.content as any,
        title: title || '',
      },
    });

    res.status(201).json(version);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get specific version
router.get('/:id/versions/:versionId', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const version = await prisma.version.findUnique({
      where: { id: req.params.versionId },
    });

    if (!version || version.documentId !== req.params.id) {
      res.status(404).json({ error: 'Version not found' });
      return;
    }

    res.json(version);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Restore version
router.post('/:id/versions/:versionId/restore', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
    });
    const version = await prisma.version.findUnique({
      where: { id: req.params.versionId },
    });

    if (!document || !version || version.documentId !== req.params.id) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    // Save current as a version first
    await prisma.version.create({
      data: {
        documentId: document.id,
        content: document.content as any,
        title: 'Auto-saved before restore',
      },
    });

    // Restore
    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: { content: version.content as any },
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- Comments ---

// List comments
router.get('/:id/comments', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const comments = await prisma.comment.findMany({
      where: { documentId: req.params.id },
      include: { author: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json(comments);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create comment
router.post('/:id/comments', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { text, from, to, parentId } = req.body;

    const comment = await prisma.comment.create({
      data: {
        documentId: req.params.id,
        authorId: req.userId!,
        text,
        from: from || 0,
        to: to || 0,
        parentId: parentId || null,
      },
      include: { author: { select: { name: true, email: true } } },
    });

    res.status(201).json(comment);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update comment
router.put('/:id/comments/:commentId', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { text, resolved } = req.body;

    const comment = await prisma.comment.update({
      where: { id: req.params.commentId },
      data: {
        ...(text !== undefined && { text }),
        ...(resolved !== undefined && { resolved }),
      },
    });

    res.json(comment);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete comment
router.delete('/:id/comments/:commentId', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.comment.delete({ where: { id: req.params.commentId } });
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export { router as documentsRouter };
