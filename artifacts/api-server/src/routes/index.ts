import { Router, type IRouter } from "express";
import healthRouter from "./health";
import tripo3dRouter from "./tripo3d";
import xNewsRouter from "./x-news";

const router: IRouter = Router();

router.use(healthRouter);
router.use(tripo3dRouter);
router.use(xNewsRouter);

export default router;
