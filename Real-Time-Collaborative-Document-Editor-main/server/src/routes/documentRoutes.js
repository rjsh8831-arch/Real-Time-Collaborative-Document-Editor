const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireDocRole } = require('../middleware/docAccess');
const docCtrl = require('../controllers/documentController');
const versionCtrl = require('../controllers/versionController');

const router = express.Router();

router.use(requireAuth);

router.post('/', docCtrl.createDocument);
router.get('/', docCtrl.listDocuments);

router.get('/:id', requireDocRole('viewer'), docCtrl.getDocument);
router.patch('/:id/title', requireDocRole('editor'), docCtrl.updateTitle);
router.delete('/:id', requireDocRole('owner'), docCtrl.deleteDocument);

router.post('/:id/share', requireDocRole('owner'), docCtrl.shareDocument);
router.delete('/:id/share/:userId', requireDocRole('owner'), docCtrl.removeCollaborator);

router.get('/:id/versions', requireDocRole('viewer'), versionCtrl.listVersions);
router.get('/:id/versions/:versionId', requireDocRole('viewer'), versionCtrl.getVersion);
router.post('/:id/versions', requireDocRole('editor'), versionCtrl.createManualSnapshot);
router.post('/:id/versions/:versionId/rollback', requireDocRole('editor'), versionCtrl.rollbackToVersion);

module.exports = router;
